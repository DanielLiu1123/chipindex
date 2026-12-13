import 'server-only'
import { isAuthenticated } from './auth'
import { withErrorHandling, type RouteHandler } from '@/shared/http/handler'

export function withAuth<C>(handler: RouteHandler<C>): RouteHandler<C> {
  return withErrorHandling(async (req, ctx) => {
    if (!await isAuthenticated()) {
      return Response.json({ code: 'unauthorized', error: 'Please sign in again.' }, { status: 401 })
    }
    return handler(req, ctx)
  })
}
