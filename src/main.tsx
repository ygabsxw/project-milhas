import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import '@fontsource-variable/dm-sans/index.css'
import '@fontsource-variable/manrope/index.css'
import './style.css'
import { demo, Store } from './app/store'
import { App } from './app/App'
const root = createRoot(document.getElementById('root')!)
if (import.meta.env.DEV && demo) {
  import('./lib/local').then(({ local }) =>
    root.render(
      <BrowserRouter>
        <Store
          adapter={local}
          session={{ userId: 'demo', role: 'admin', displayName: 'Marina', members: [] }}
        >
          <App />
        </Store>
      </BrowserRouter>,
    ),
  )
} else
  import('./app/Private').then(({ Private }) =>
    root.render(
      <BrowserRouter>
        <Private />
      </BrowserRouter>,
    ),
  )
if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register('/sw.js')
