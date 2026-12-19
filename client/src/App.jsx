import { Navigate, Route, Routes } from 'react-router';
import Navbar from './components/Navbar';
import { GuestRoute, ProtectedRoute } from './components/RouteGuards';
import { AuthProvider } from './context/AuthContext';
import HomePage from './pages/HomePage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import SubmissionDetailsPage from './pages/SubmissionDetailsPage';
import SubmitEvidencePage from './pages/SubmitEvidencePage';
import TaskDashboardPage from './pages/TaskDashboardPage';
import TaskDetailsPage from './pages/TaskDetailsPage';
import TaskFormPage from './pages/TaskFormPage';
import UsersPage from './pages/UsersPage';

const adminOnly = (page) => <ProtectedRoute roles={['admin']}>{page}</ProtectedRoute>;

function App() {
  return (
    <AuthProvider>
      <div className="min-h-screen bg-slate-50">
        <Navbar />
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/login" element={<GuestRoute><LoginPage /></GuestRoute>} />
          <Route path="/register" element={<GuestRoute><RegisterPage /></GuestRoute>} />

          <Route path="/admin" element={adminOnly(<TaskDashboardPage title="Tasks" description="Create, assign and track every task." />)} />
          <Route path="/admin/tasks/new" element={adminOnly(<TaskFormPage />)} />
          <Route path="/admin/tasks/:id/edit" element={adminOnly(<TaskFormPage />)} />
          <Route path="/admin/users" element={adminOnly(<UsersPage />)} />

          <Route
            path="/contributor"
            element={
              <ProtectedRoute roles={['contributor']}>
                <TaskDashboardPage mine title="My tasks" description="Tasks assigned to you." />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reviewer"
            element={
              <ProtectedRoute roles={['reviewer']}>
                <TaskDashboardPage
                  title="Tasks for review"
                  description="Tasks where work has started. Evidence review arrives in a later stage."
                  statuses={['In Progress', 'Completed']}
                />
              </ProtectedRoute>
            }
          />

          {/* Any signed-in role; the API decides whether this user may see the task. */}
          <Route path="/tasks/:id" element={<ProtectedRoute><TaskDetailsPage /></ProtectedRoute>} />
          <Route path="/tasks/:id/submit" element={<ProtectedRoute roles={['contributor']}><SubmitEvidencePage /></ProtectedRoute>} />
          <Route path="/submissions/:id" element={<ProtectedRoute><SubmissionDetailsPage /></ProtectedRoute>} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </AuthProvider>
  );
}

export default App;
