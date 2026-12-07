import { createHashRouter, Navigate } from 'react-router'
import { Shell } from './Shell'
import { ChangesView } from './views/ChangesView'
import { DoctorView } from './views/DoctorView'
import { FoldersView } from './views/FoldersView'
import { KeysView } from './views/KeysView'
import { ReposView } from './views/ReposView'
import { SettingsView } from './views/SettingsView'

export const router = createHashRouter([
  {
    path: '/',
    element: <Shell />,
    children: [
      { index: true, element: <Navigate to="/folders" replace /> },
      { path: 'folders', element: <FoldersView /> },
      { path: 'keys', element: <KeysView /> },
      { path: 'repos', element: <ReposView /> },
      { path: 'doctor', element: <DoctorView /> },
      { path: 'changes', element: <ChangesView /> },
      { path: 'settings', element: <SettingsView /> },
      { path: '*', element: <Navigate to="/folders" replace /> }
    ]
  }
])
