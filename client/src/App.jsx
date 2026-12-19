import { Navigate, Route, Routes } from 'react-router';
import FlashMessage from './components/FlashMessage';
import Navbar from './components/Navbar';
import { GuestRoute, ProtectedRoute } from './components/RouteGuards';
import { AuthProvider } from './context/AuthContext';
import AdminOverviewPage from './pages/AdminOverviewPage';
import HomePage from './pages/HomePage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ReviewDashboardPage from './pages/ReviewDashboardPage';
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
      <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
        <Navbar />
        <FlashMessage />
        {/* The one <main> landmark; "Skip to content" jumps here. */}
        <main id="main" tabIndex={-1} className="flex-1 outline-none">
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/login" element={<GuestRoute><LoginPage /></GuestRoute>} />
            <Route path="/register" element={<GuestRoute><RegisterPage /></GuestRoute>} />

            <Route path="/admin" element={adminOnly(<AdminOverviewPage />)} />
            <Route path="/admin/tasks" element={adminOnly(<TaskDashboardPage title="Tasks" description="Create, assign and track every task." />)} />
            <Route path="/admin/tasks/new" element={adminOnly(<TaskFormPage />)} />
            <Route path="/admin/tasks/:id/edit" element={adminOnly(<TaskFormPage />)} />
            <Route path="/admin/users" element={adminOnly(<UsersPage />)} />

            <Route
              path="/contributor"
              element={
                <ProtectedRoute roles={['contributor']}>
                  <TaskDashboardPage mine showStats title="My tasks" description="Tasks assigned to you, and where each one stands." />
                </ProtectedRoute>
              }
            />
            <Route path="/reviewer" element={<ProtectedRoute roles={['reviewer']}><ReviewDashboardPage /></ProtectedRoute>} />
            <Route
              path="/reviewer/tasks"
              element={
                <ProtectedRoute roles={['reviewer']}>
                  <TaskDashboardPage
                    title="Tasks in review"
                    description="Tasks where work has started, with their evidence."
                    statuses={['In Progress', 'Completed']}
                  />
                </ProtectedRoute>
              }
            />

            {/* Any signed-in role; the API decides whether this user may see the task. */}
            {/* /submissions/:id is also the review page: reviewers approve or reject there. */}
            <Route path="/tasks/:id" element={<ProtectedRoute><TaskDetailsPage /></ProtectedRoute>} />
            <Route path="/tasks/:id/submit" element={<ProtectedRoute roles={['contributor']}><SubmitEvidencePage /></ProtectedRoute>} />
            <Route path="/submissions/:id" element={<ProtectedRoute><SubmissionDetailsPage /></ProtectedRoute>} />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
    </AuthProvider>
  );
}

export default App;
