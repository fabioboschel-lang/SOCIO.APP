import {
  createClient
} from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js/+esm"


const supabaseUrl =
  "https://qexgbswdbwlpydolpcll.supabase.co"

const supabaseKey =
  "sb_publishable_3Vo6VOuDzVbN5355c9HeDA_1YwQPR6l"


export const supabase =
  createClient(
    supabaseUrl,
    supabaseKey,
    {
      global: {
        fetch: (input, init) => {
          const url = input instanceof Request ? input.url : String(input);
          // La redirección de OAuth puede descargar la página inmediatamente.
          if (url === `${supabaseUrl}/rest/v1/rpc/increment_analytics_counter`) {
            return fetch(input, { ...init, keepalive: true });
          }
          return fetch(input, init);
        }
      },
      auth: {
        flowType:
          "pkce",

        persistSession:
          true,

        detectSessionInUrl:
          true
      }
    }
  )


export const authInicializada =
  new Promise(
    (resolve) => {

      const {
        data: {
          subscription
        }
      } =
        supabase.auth.onAuthStateChange(
          (
            event,
            session
          ) => {

            if (
              event ===
              "INITIAL_SESSION"
            ) {

              subscription.unsubscribe()

              resolve(
                session
              )

            }
          }
        )

    }
  )
