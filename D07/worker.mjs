// No live authority or transport exists. Even a configuration override fails closed.
export default {
  fetch() { return new Response(null,{status:404}) },
  scheduled() { return 'OFF' }
}
