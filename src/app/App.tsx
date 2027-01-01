import { Family } from '../features/Family'
import { TripDetail } from '../features/Trips'
import { OfferForm } from '../features/OfferForm'
import { Settings, Sources } from '../features/Settings'
import { Notices } from '../features/Alerts'
import { Detail } from '../features/Detail'
import { useEffect } from 'react'
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { Bell, House, Plane, Search, TicketPercent, UserRound, Coins } from 'lucide-react'
import { demo, useApp } from './store'
import { Board, Home } from '../features/Board'
import { Results } from '../features/Results'
import { BookedFlights } from '../features/BookedFlights'
const nav = [
  ['/', 'Início', House],
  ['/buscar', 'Buscar', Search],
  ['/voos', 'Meus voos', Plane],
  ['/promocoes', 'Promoções', TicketPercent],
  ['/milhas', 'Milhas', Coins],
  ['/familia', 'Meu espaço', UserRound],
] as const
export function App() {
  const { profile, session, rows } = useApp(),
    loc = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [loc.pathname])
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    const root = document.documentElement
    const update = () => {
      root.style.setProperty('--visible-height', `${viewport.height}px`)
      root.style.setProperty('--visible-top', `${viewport.offsetTop}px`)
    }
    update()
    viewport.addEventListener('resize', update)
    viewport.addEventListener('scroll', update)
    return () => {
      viewport.removeEventListener('resize', update)
      viewport.removeEventListener('scroll', update)
      root.style.removeProperty('--visible-height')
      root.style.removeProperty('--visible-top')
    }
  }, [])
  return (
    <>
      <header>
        <div className="wrap between">
          <Link to="/" className="brand">
            <svg viewBox="0 0 64 64" width="42" aria-hidden="true">
              <path d="M2 47 42 7 28 44 13 53l7-16Z" fill="#f65b30" />
              <path d="m29 47 16-37 15 46-14-6-3-19-6 13Z" fill="currentColor" />
            </svg>
            avoa
          </Link>
          <nav aria-label="Navegação principal">
            {nav.map(([to, name, Icon]) => (
              <NavLink
                key={to}
                end={to === '/'}
                to={to}
                className={to === '/buscar' ? 'desktop-search' : undefined}
              >
                <Icon aria-hidden="true" />
                <span>{name}</span>
              </NavLink>
            ))}
          </nav>
          <div className="row">
            {demo && <span className="demo">Demonstração</span>}
            <Link className="icon" aria-label="Notificações" to="/avisos">
              <Bell />
              {rows('notice').some((n) => !n.data.readAt) && <i />}
            </Link>
            <Link aria-label="Configurações" className="avatar" to="/configuracoes">
              {(profile.name || session.displayName || 'A')[0]}
            </Link>
          </div>
        </div>
      </header>
      <main>
        <Routes>
          <Route path="/configuracoes" element={<Settings />} />
          <Route path="/configuracoes/fontes" element={<Sources />} />
          <Route path="/nova" element={<OfferForm key={loc.key} />} />
          <Route path="/oferta/:id/editar" element={<OfferForm key={loc.key} />} />
          <Route path="/avisos" element={<Notices />} />
          <Route path="/familia/*" element={<Family />} />
          <Route path="/viagem/:id" element={<TripDetail key={loc.key} />} />
          <Route
            path="/voos"
            element={
              <div className="wrap page">
                <BookedFlights full />
              </div>
            }
          />
          <Route path="/" element={<Home />} />
          <Route path="/buscar/*" element={<Results key={loc.key} />} />
          <Route path="/promocoes" element={<Board />} />
          <Route path="/milhas" element={<Board miles />} />
          <Route path="/oferta/:id" element={<Detail key={loc.key} />} />
          <Route
            path="*"
            element={
              <div className="wrap page">
                <Link to="/">Voltar ao início</Link>
              </div>
            }
          />
        </Routes>
      </main>
    </>
  )
}
