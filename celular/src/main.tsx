import { createRoot } from 'react-dom/client'
import '../../web/src/temas.css'
import '../../web/src/tema-fay.css'
import './estilo.css'
import { App } from './App'
import { comecarCores } from './preferencias'
comecarCores()
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {})
createRoot(document.getElementById('raiz')!).render(<App />)
