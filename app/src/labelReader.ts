import { createWorker, OEM } from 'tesseract.js'
import workerPath from 'tesseract.js/dist/worker.min.js?url'
import corePath from 'tesseract.js-core/tesseract-core-lstm.wasm.js?url'
import { processPhoto } from './storage'

export async function readLabel(file: File, signal: AbortSignal, progress: (value: number) => void) {
  const photo = await processPhoto(file)
  signal.throwIfAborted()
  const worker = await createWorker('eng+rus', OEM.LSTM_ONLY, {
    langPath: new URL(import.meta.env.BASE_URL + 'ocr', window.location.origin).href,
    workerPath,
    corePath,
    workerBlobURL: false,
    cacheMethod: 'none',
    logger: ({ status, progress: fraction }) => {
      if (!signal.aborted && status === 'recognizing text') progress(Math.round(fraction * 100))
    },
    errorHandler: () => {
      /* Ошибки обрабатывает форма. */
    },
  })
  const stop = () => {
    void worker.terminate()
  }
  signal.addEventListener('abort', stop, { once: true })
  try {
    signal.throwIfAborted()
    const { data } = await worker.recognize(photo.full)
    return data.text.trim()
  } finally {
    signal.removeEventListener('abort', stop)
    await worker.terminate()
  }
}
