import { solve } from './api'
import type { Book } from './catalog'
self.onmessage = (e: MessageEvent<Book>) => self.postMessage(solve(e.data))
