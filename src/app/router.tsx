import { Route, Routes } from 'react-router';
import { GuestRoute, AuthenticatedRoute, ApprovedRoute, AdminRoute } from '@/routes/auth-guards';
import { AuthLayout } from '@/layouts/AuthLayout';
import { AppLayout } from '@/layouts/AppLayout';
import { AdminLayout } from '@/layouts/AdminLayout';
import { LoginPage } from '@/pages/auth/LoginPage';
import { RegisterPage } from '@/pages/auth/RegisterPage';
import { AccountStatusPage } from '@/pages/auth/AccountStatusPage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { PlaceholderPage } from '@/pages/PlaceholderPage';

const memberPages = [
    { path: '/', title: 'Главная', description: 'Ваша семейная книга любимых рецептов.' },
    { path: '/recipes', title: 'Все рецепты', description: 'Рецепты, которыми хочется поделиться с близкими.' },
    { path: '/recipes/new', title: 'Добавление рецепта', description: 'Здесь можно будет сохранить новый семейный рецепт.' },
    { path: '/recipes/:id', title: 'Просмотр рецепта', description: 'Здесь появятся ингредиенты и шаги приготовления.' },
    { path: '/recipes/:id/edit', title: 'Редактирование рецепта', description: 'Здесь можно будет дополнить и уточнить рецепт.' },
    { path: '/random', title: 'Случайное блюдо', description: 'Место для вдохновения, когда хочется приготовить что-то новое.' }
];
const adminPages = [
    { path: '/admin', title: 'Администрирование', description: 'Настройки и управление семейной книгой рецептов.' },
    { path: '/admin/users', title: 'Пользователи', description: 'Здесь появится управление заявками и доступом пользователей.' }
];

export function AppRoutes() {
    return <Routes>
        <Route element={<GuestRoute />}><Route element={<AuthLayout />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
        </Route></Route>
        <Route element={<AuthenticatedRoute />}>
            <Route element={<AuthLayout />}><Route path="/account/status" element={<AccountStatusPage />} /></Route>
            <Route element={<ApprovedRoute />}>
                <Route element={<AppLayout />}>{memberPages.map(page => <Route key={page.path} path={page.path} element={<PlaceholderPage title={page.title} description={page.description} />} />)}</Route>
                <Route element={<AdminRoute />}><Route element={<AdminLayout />}>
                    {adminPages.map(page => <Route key={page.path} path={page.path} element={<PlaceholderPage title={page.title} description={page.description} />} />)}
                </Route></Route>
            </Route>
        </Route>
        <Route element={<AuthLayout />}><Route path="*" element={<NotFoundPage />} /></Route>
    </Routes>;
}
