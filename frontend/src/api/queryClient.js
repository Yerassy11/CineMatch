import { QueryClient } from '@tanstack/react-query'
import { request } from './client.js'

// Default query key: [path, language, params]. Keep credentials out of query keys.
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      queryFn: ({ queryKey: [path, lang, params], signal }) =>
        request(path, { lang, params, signal }),
      staleTime: 30_000,
      retry: (count, error) =>
        count < 1 && (!error.status || error.status >= 500),
    },
  },
})
