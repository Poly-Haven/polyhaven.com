const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

// Exercise the real downloader and ZIP implementation with synthetic CDN responses.
// Only the surrounding browser/worker host objects are replaced; no live network is used.
const publicDir = path.resolve(__dirname, '../public');
const script = name => fs.readFileSync(path.join(publicDir, name), 'utf8');
const successBody = 'valid texture bytes';
const errorBody = 'missing CDN object!'; // same byte length, so even expected ZIP length matches
assert.equal(successBody.length, errorBody.length);
const files = [
    { url: 'https://cdn.invalid/first', size: successBody.length, path: 'textures/first.png' },
    { url: 'https://cdn.invalid/second', size: successBody.length, path: 'textures/second.png' },
];

function environment(status) {
    const received = [];
    const context = vm.createContext({
        console: { log() {}, warn() {}, error() {} },
        fetch: async url => {
            received.push(url);
            const code = url === files[1].url ? status : 200;
            return new Response(code === 200 ? successBody : errorBody, { status: code });
        },
        Response, Headers, Blob, Uint8Array, TextEncoder, ReadableStream,
        setTimeout() {},
    });
    return { context, received };
}

function assertZip(bytes) {
    const buffer = Buffer.from(bytes);
    assert.equal(buffer.readUInt32LE(0), 0x04034b50);
    assert.equal(buffer.readUInt32LE(buffer.length - 22), 0x06054b50);
    assert.equal(buffer.readUInt16LE(buffer.length - 12), 2);
    assert.ok(buffer.includes(successBody));
    assert.ok(!buffer.includes(errorBody));
}

async function inMemory(status) {
    const { context, received } = environment(status);
    const blobs = [];
    Object.assign(context, {
        navigator: {}, window: {navigator: {}}, location: {},
        UAParser: () => ({browser: {name: 'Chrome'}}),
        URL: { createObjectURL(blob) { blobs.push(blob); return 'blob:synthetic'; } },
    });
    vm.runInContext(script('download-js/zip.js'), context);
    vm.runInContext(script('download-js/download.js'), context);
    context.files = files;
    const run = () => vm.runInContext("startDownload('test', files)", context);
    if (status === 200) {
        await run();
        assert.equal(blobs.length, 1);
        assertZip(await blobs[0].arrayBuffer());
    } else {
        await assert.rejects(run, /Download failed/);
        assert.equal(blobs.length, 0, 'must not offer a corrupt ZIP URL');
        assert.equal(context.location.href, undefined);
    }
    assert.deepEqual(received, files.map(file => file.url));
    assert.equal(vm.runInContext('downloadStatus.activeCount', context), 0);
}

async function streaming(status) {
    const { context, received } = environment(status);
    const listeners = new Map();
    context.self = {
        importScripts: name => vm.runInContext(script(name), context),
        addEventListener: (type, listener) => listeners.set(type, listener),
        clients: { matchAll: async () => [] },
    };
    vm.runInContext(script('download-sw.js'), context);
    const url = 'https://site.invalid/__download__/test.zip';
    let configured = false;
    listeners.get('message')({ data: {command: 'create', data: {url, files}},
        ports: [{postMessage: message => { configured = message.result; }}] });
    assert.equal(configured, true);
    let response;
    listeners.get('fetch')({request: {url}, respondWith: value => { response = value; }});
    assert.ok(response instanceof Response);
    if (status === 200) {
        const bytes = await response.arrayBuffer();
        assertZip(bytes);
        assert.equal(bytes.byteLength, Number(response.headers.get('Content-Length')));
    } else {
        await assert.rejects(response.arrayBuffer(), new RegExp(`HTTP ${status}`));
    }
    assert.deepEqual(received, files.map(file => file.url));
    assert.equal(vm.runInContext('activeCount', context), 0);
}

for (const status of [200, 404, 500]) {
    test(`in-memory ZIP, CDN status ${status}`, () => inMemory(status));
    test(`streaming ZIP, CDN status ${status}`, () => streaming(status));
}
