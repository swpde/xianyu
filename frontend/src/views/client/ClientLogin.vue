<template>
  <main class="auth-page">
    <section class="auth-panel">
      <h1 class="title">授权短信接收</h1>
      <p class="muted">请输入客户激活码进入受控测试环境。</p>
      <el-alert class="notice" type="warning" :closable="false" show-icon title="仅限合法授权业务测试，禁止用于绕过第三方风控、批量注册、欺诈或垃圾营销。" />
      <el-form :model="form" label-position="top" @submit.prevent="submit">
        <el-form-item label="激活码">
          <el-input v-model="form.code" size="large" clearable placeholder="请输入激活码" />
        </el-form-item>
        <el-button type="primary" size="large" :loading="loading" class="full" @click="submit">登录</el-button>
      </el-form>
    </section>
  </main>
</template>

<script setup lang="ts">
import { reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { http } from '../../api/http';

const route = useRoute();
const router = useRouter();
const loading = ref(false);
const form = reactive({ code: '' });

async function submit() {
  loading.value = true;
  try {
    const { data } = await http.post('/client/login', { linkId: route.params.linkId, code: form.code });
    localStorage.setItem('client_token', data.token);
    localStorage.removeItem('admin_token');
    router.push('/dashboard');
  } catch (error: any) {
    ElMessage.error(error.response?.data?.error?.message ?? '登录失败');
  } finally {
    loading.value = false;
  }
}
</script>

<style scoped>
.notice { margin: 18px 0; }
.full { width: 100%; }
</style>
