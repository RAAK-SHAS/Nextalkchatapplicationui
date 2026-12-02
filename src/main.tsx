import React from 'react'
import ReactDOM from 'react-dom/client'
import App from "./app/App"
import './styles/index.css'

// Figma's preview bridge can inspect non-keyboard events as if they were
// KeyboardEvents. Keep those events compatible without changing real keyboard
// event behavior, whose prototype already provides this method.
const eventPrototype = Event.prototype as Event & {
  getModifierState?: (key: string) => boolean
}

if (typeof eventPrototype.getModifierState !== "function") {
  Object.defineProperty(eventPrototype, "getModifierState", {
    configurable: true,
    value: () => false,
  })
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
