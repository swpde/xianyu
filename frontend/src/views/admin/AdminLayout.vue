<template>
  <div class="admin-layout">
    <aside class="sidebar">
      <strong>SMS Admin</strong>
      <router-link to="/admin/dashboard">数据统计</router-link>
      <router-link to="/admin/activation-codes">激活码</router-link>
      <router-link to="/admin/orders">订单</router-link>
      <router-link to="/admin/api">API 测试</router-link>
      <router-link to="/admin/logs">日志</router-link>
      <a href="#" @click.prevent="logout">退出</a>
    </aside>
    <main class="content">
      <router-view />
    </main>
  </div>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router';
const router = useRouter();
function logout() {
  localStorage.removeItem('admin_token');
  router.push('/admin/login');
}
</script>
