import { Routes, Route, Navigate } from 'react-router-dom';
import LoginPage from '@/features/auth/LoginPage';
import ResetPasswordRequestPage from '@/features/auth/ResetPasswordRequestPage';
import  ResetPasswordConfirmPage from '@/features/auth/ResetPasswordConfirmPage';
import ProtectedLayout from '@/components/ProtectedLayout';
import DashboardPage from '@/features/dashboard/DashboardPage';
import ChangePasswordPage from '@/features/auth/ChangePasswordPage'

import FieldsPage from "@/features/fields/FieldsPage"
import FieldDetailPage from "@/features/fields/FieldDetailPage"
import WellsPage from "@/features/wells/WellsPage"
import WellDetailPage from "@/features/wells/WellDetailPage" 
import ContourPointPage from "@/features/contour/ContourPointPage"
import MeasurementsPage from "@/features/measurements/MeasurementsPage"

import ProductionPage from "@/features/production/ProductionPage"
import ForecastsPage from "@/features/forecasts/ForecastsPage"
import InterventionsPage from "@/features/interventions/InterventionsPage"
import SeparatorStagesPage      from "@/features/separatorStages/SeparatorStagesPage"
import UsersPage from "@/features/admin/UsersPage"
import UserDetailPage from "@/features/admin/UserDetailPage"
import RolesPage from "@/features/admin/RolesPage"
import GroupsPage from "@/features/admin/GroupsPage"
import GroupsDetailPage from "@/features/admin/GroupDetailPage"
import PermissionsPage from "@/features/admin/PermissionsPage"


function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/reset-password-request" element={<ResetPasswordRequestPage />} />
      <Route path="/reset-password" element={<ResetPasswordConfirmPage />} />
      <Route path="/change-password" element={<ChangePasswordPage />} />
      <Route path="/" element={<ProtectedLayout />}>
        <Route index element={<DashboardPage />} />
        <Route path="dashboard" element={<DashboardPage />} /> 
        <Route path="dashboard"      element={<DashboardPage />} />
        <Route path="fields"         element={<FieldsPage />} />
        <Route path="fields/:fieldId" element={<FieldDetailPage />} />
        <Route path="wells"          element={<WellsPage />} />
        <Route path="wells/:wellId" element={<WellDetailPage />} />
        <Route path="contour"        element={<ContourPointPage />} />
        <Route path="measurements"   element={<MeasurementsPage />} />
        
        <Route path="production"     element={<ProductionPage />} />
        <Route path="separator-stages" element={<SeparatorStagesPage />} />
        <Route path="forecasts"      element={<ForecastsPage />} />
        <Route path="interventions"  element={<InterventionsPage />} />
        <Route path="users"          element={<UsersPage />} />
        <Route path="users/:userId" element={<UserDetailPage />} />
        <Route path="roles"          element={<RolesPage />} />
        <Route path="groups"         element={<GroupsPage />} />
        <Route path="groups/:groupId" element={<GroupsDetailPage />} />
        <Route path="permissions"    element={<PermissionsPage />} />
       
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
export default AppRoutes