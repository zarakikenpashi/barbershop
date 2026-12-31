import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import Loyalty from './Loyalty.jsx'
import LoyaltyPoster from './LoyaltyPoster.jsx'
import LoyaltyStaff from './LoyaltyStaff.jsx'

const PAGES = { '/fidelite': Loyalty, '/fidelite/affiche': LoyaltyPoster, '/fidelite/coiffeur': LoyaltyStaff }
const Page = PAGES[window.location.pathname.replace(/\/$/, '')] || App

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Page />
  </StrictMode>,
)
