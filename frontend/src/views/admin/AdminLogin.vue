<template>
  <main class="auth-page">
    <section class="auth-panel">
      <h1 class="title">管理员登录</h1>
      <p class="muted">密码错误次数过多会临时锁定账号。</p>
      <el-form :model="form" label-position="top" @submit.prevent="submit">
        <el-form-item label="用户名"><el-input v-model="form.username" size="large" /></el-form-item>
        <el-form-item label="密码"><el-input v-model="form.password" size="large" show-password type="password" /></el-form-item>
        <el-button type="primary" size="large" class="full" :loading="loading" @click="submit">登录</el-button>
      </el-form>
    </section>
  </main>
</template>

<script setup lang="ts">
import { reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { http } from '../../api/http';

const router = useRouter();
const loading = ref(false);
const form = reactive({ username: 'admin', password: '' });

async function submit() {
  loading.value = true;
  try {
    const { data } = await http.post('/admin/login', form);
    localStorage.setItem('admin_token', data.token);
    localStorage.removeItem('client_token');
    router.push('/admin/dashboard');
  } catch (error: any) {
    ElMessage.error(error.response?.data?.error?.message ?? '登录失败');
  } finally {
    loading.value = false;
  }
}
</script>

<style scoped>.full { width: 100%; }</style>
