import { createListenerMiddleware } from "@reduxjs/toolkit"
import { sameWxRadarLoopAction } from "app/wxRadarTime"
import type { AppDispatch, RootState } from "app/store"
import { api } from "services/api"
import { setWxRadarFrameOffset } from "services/mapSlice"
import { selectWxRadarLoopAction } from "services/wxRadarApi"

/**
 * Runs the wx radar loop: whenever what the loop should do next changes
 * (`selectWxRadarLoopAction`), the pending timer is dropped and, if there is
 * something to do, a new one is started that moves the loop on.
 */
export const createWxRadarPlayback = (): ReturnType<
  typeof createListenerMiddleware
>["middleware"] => {
  const listener = createListenerMiddleware()

  listener.startListening.withTypes<RootState, AppDispatch>()({
    predicate: (_action, state, previousState) =>
      !sameWxRadarLoopAction(
        selectWxRadarLoopAction(state),
        selectWxRadarLoopAction(previousState),
      ),
    effect: async (_action, listenerApi) => {
      listenerApi.cancelActiveListeners()

      const loopAction = selectWxRadarLoopAction(listenerApi.getState())
      if (!loopAction) return
      if (loopAction.kind === "sync") {
        listenerApi.dispatch(setWxRadarFrameOffset(loopAction.offset))
        return
      }

      await listenerApi.delay(loopAction.delay) // stops here if cancelled
      if (loopAction.wraps) {
        // A new cycle starts with a fresh frame list. Without a subscription,
        // so nothing is left behind after the request.
        void listenerApi.dispatch(
          api.endpoints.wxRadarFrames.initiate(undefined, {
            forceRefetch: true,
            subscribe: false,
          }),
        )
      }
      listenerApi.dispatch(setWxRadarFrameOffset(loopAction.nextOffset))
    },
  })

  return listener.middleware
}
