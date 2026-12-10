import { Navigate, Route, Routes } from 'react-router';
import { GuestRoute, AuthenticatedRoute, ApprovedRoute, AdminRoute } from '@/routes/auth-guards';
import { AuthLayout } from '@/layouts/AuthLayout';
import { AppLayout } from '@/layouts/AppLayout';
import { AdminLayout } from '@/layouts/AdminLayout';
import { UpdateNotifierLayout } from '@/layouts/UpdateNotifierLayout';
import { LoginPage } from '@/pages/auth/LoginPage';
import { RegisterPage } from '@/pages/auth/RegisterPage';
import { AccountStatusPage } from '@/pages/auth/AccountStatusPage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { PlaceholderPage } from '@/pages/PlaceholderPage';
import { UsersPage } from '@/pages/admin/UsersPage';
import { RecipesPage } from '@/pages/recipes/RecipesPage';
import { createRecipeRequest } from '@/components/recipes/create-recipe-navigation';
import { NewsPage } from '@/pages/news/NewsPage';
import { newsReleases } from '@/content/news';

const memberPages = [
    { path: '/random', title: 'Случайный рецепт', description: 'Место для вдохновения, когда хочется приготовить что-то новое.' }
];
const adminPages = [
    { path: '/admin', title: 'Администрирование', description: 'Настройки и управление семейной книгой рецептов.' }
];

function CreateRecipeRedirect() {
    return <Navigate to="/my-recipes" replace state={createRecipeRequest} />;
}

export function AppRoutes() {
    return <Routes>
        <Route element={<GuestRoute />}><Route element={<AuthLayout />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
        </Route></Route>
        <Route element={<AuthenticatedRoute />}>
            <Route element={<AuthLayout />}><Route path="/account/status" element={<AccountStatusPage />} /></Route>
            <Route element={<ApprovedRoute />}><Route element={<UpdateNotifierLayout />}>
                <Route element={<AppLayout />}>
                    <Route path="/" element={<Navigate to="/recipes" replace />} />
                    <Route path="/news" element={<NewsPage releases={newsReleases} />} />
                    {memberPages.map(page => <Route key={page.path} path={page.path} element={<PlaceholderPage title={page.title} description={page.description} />} />)}
                    <Route path="/recipes" element={<RecipesPage />} />
                    {/* The old create URLs open the shell's create dialog over My Recipes (owner decisions 2026-12-10). */}
                    <Route path="/recipes/new" element={<CreateRecipeRedirect />} />
                    <Route path="/recipes/:id" element={<RecipesPage />} />
                    <Route path="/recipes/:id/edit" element={<RecipesPage editor />} />
                    <Route path="/my-recipes" element={<RecipesPage scope="mine" />} />
                    <Route path="/my-recipes/new" element={<CreateRecipeRedirect />} />
                    <Route path="/my-recipes/:id" element={<RecipesPage scope="mine" />} />
                    <Route path="/my-recipes/:id/edit" element={<RecipesPage scope="mine" editor />} />
                </Route>
                <Route element={<AdminRoute />}><Route element={<AdminLayout />}>
                    {adminPages.map(page => <Route key={page.path} path={page.path} element={<PlaceholderPage title={page.title} description={page.description} />} />)}
                    <Route path="/admin/users" element={<UsersPage />} />
                </Route></Route>
            </Route></Route>
        </Route>
        <Route element={<AuthLayout />}><Route path="*" element={<NotFoundPage />} /></Route>
    </Routes>;
}
