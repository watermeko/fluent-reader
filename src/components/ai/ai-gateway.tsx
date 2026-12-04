import { useEffect } from "react"
import { useAppDispatch } from "../../scripts/reducer"
import {
    AI_CHUNK,
    finishAI,
    handleAIStreamError,
} from "../../scripts/models/ai"

export function AIGateway() {
    const dispatch = useAppDispatch()

    useEffect(() => {
        const offChunk = window.ai.onChunk(chunk => {
            dispatch({
                type: AI_CHUNK,
                requestId: chunk.requestId,
                delta: chunk.delta,
            })
        })
        const offDone = window.ai.onDone(done => {
            void dispatch(finishAI(done.requestId, done.content))
        })
        const offError = window.ai.onError(error => {
            dispatch(
                handleAIStreamError(
                    error.requestId,
                    error.message,
                    error.aborted
                )
            )
        })
        return () => {
            offChunk()
            offDone()
            offError()
        }
    }, [dispatch])

    return null
}
