// fetch() for our own API, from server-side code only (getStaticProps, getServerSideProps, pages/api).
// Without a User-Agent these calls go out as "node", the same as any anonymous script.
// Don't use it in the browser: that already sends its own User-Agent, and overriding the header makes
// some browsers send a CORS preflight.
const USER_AGENT = 'PolyHavenWebsite/1.0 (https://polyhaven.com)'

export const apiFetch = (url: string, init: RequestInit = {}) =>
  fetch(url, { ...init, headers: { ...init.headers, 'User-Agent': USER_AGENT } })
