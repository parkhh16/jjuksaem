import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { Debug } from './Debug.tsx'

const debug = new URLSearchParams(location.search).has('debug')

createRoot(document.getElementById('root')!).render(<StrictMode>{debug ? <Debug /> : <App />}</StrictMode>)
