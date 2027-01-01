import { Navigate, Route, Routes, useMatch } from 'react-router';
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
import { GroupsPage } from '@/pages/groups/GroupsPage';
import { GroupPage } from '@/pages/groups/GroupPage';
import { FavouritesPage } from '@/pages/favourites/FavouritesPage';
import { createRecipeRequest } from '@/components/recipes/create-recipe-navigation';
import { NewsPage } from '@/pages/news/NewsPage';
import { GuidePage } from '@/pages/guide/GuidePage';
import { guideSections } from '@/content/guide';
import { newsReleases } from '@/content/news';
import { AccountPage } from '@/pages/account/AccountPage';
import { useViewport } from '@/hooks/useViewport';

const memberPages = [
    { path: '/random', title: 'Случайный рецепт', description: 'Место для вдохновения, когда хочется приготовить что-то новое.' }
];
const adminPages = [
    { path: '/admin', title: 'Администрирование', description: 'Настройки и управление семейной книгой рецептов.' }
];

function CreateRecipeRedirect() {
    return <Navigate to="/my-recipes" replace state={createRecipeRequest} />;
}

const accountPath = '/account';

// account-page UI-002: /account exists below 1024 px only; from 1024 px it is the full-screen 404 of unknown addresses,
// also when the window is widened while it is open. One layout for all member pages, so moving between them and
// /account keeps the shell mounted.
function MemberLayout() {
    const desktop = useViewport() === 'desktop';
    const onAccount = useMatch(accountPath) !== null;
    return desktop && onAccount ? <AuthLayout><NotFoundPage /></AuthLayout> : <AppLayout />;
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
                <Route element={<MemberLayout />}>
                    <Route path="/" element={<Navigate to="/recipes" replace />} />
                    <Route path={accountPath} element={<AccountPage />} />
                    <Route path="/news" element={<NewsPage releases={newsReleases} />} />
                    <Route path="/guide" element={<GuidePage sections={guideSections} />} />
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
                    {/* groups-page UI-001; a group's recipes open inside it (owner decision 2026-12-27, issue #173). */}
                    <Route path="/groups" element={<GroupsPage />} />
                    <Route path="/groups/:groupId" element={<GroupPage />} />
                    <Route path="/groups/:groupId/:id" element={<GroupPage />} />
                    <Route path="/groups/:groupId/:id/edit" element={<GroupPage editor />} />
                    {/* favourites-page UI-001, UI-031. */}
                    <Route path="/favourites" element={<FavouritesPage />} />
                    <Route path="/favourites/:id" element={<FavouritesPage />} />
                    <Route path="/favourites/:id/edit" element={<FavouritesPage editor />} />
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
