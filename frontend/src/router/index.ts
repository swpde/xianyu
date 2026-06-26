import { createRouter, createWebHistory } from 'vue-router';
import ClientLogin from '../views/client/ClientLogin.vue';
import ClientDashboard from '../views/client/ClientDashboard.vue';
import AdminLogin from '../views/admin/AdminLogin.vue';
import AdminLayout from '../views/admin/AdminLayout.vue';
import AdminDashboard from '../views/admin/AdminDashboard.vue';
import ActivationCodes from '../views/admin/ActivationCodes.vue';
import Orders from '../views/admin/Orders.vue';
import Logs from '../views/admin/Logs.vue';
import ProviderTest from '../views/admin/ProviderTest.vue';

export default createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', redirect: '/dashboard' },
    { path: '/access/:linkId', component: ClientLogin },
    { path: '/dashboard', component: ClientDashboard },
    { path: '/admin/login', component: AdminLogin },
    {
      path: '/admin',
      component: AdminLayout,
      children: [
        { path: '', redirect: '/admin/dashboard' },
        { path: 'dashboard', component: AdminDashboard },
        { path: 'activation-codes', component: ActivationCodes },
        { path: 'orders', component: Orders },
        { path: 'logs', component: Logs },
        { path: 'api', component: ProviderTest }
      ]
    }
  ]
});
