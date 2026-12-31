import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import Loyalty from './Loyalty.jsx'
import LoyaltyScreen from './LoyaltyScreen.jsx'

const PAGES = { '/fidelite': Loyalty, '/fidelite/ecran': LoyaltyScreen }
const Page = PAGES[window.location.pathname.replace(/\/$/, '')] || App

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Page />
  </StrictMode>,
)
