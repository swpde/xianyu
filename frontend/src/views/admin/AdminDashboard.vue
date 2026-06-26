<template>
  <div>
    <div class="toolbar">
      <div>
        <h1 class="title">数据统计</h1>
        <p class="muted">今日关键指标与第三方接口健康度。</p>
      </div>
      <el-button @click="load">刷新</el-button>
    </div>
    <div class="grid">
      <section class="panel"><span class="muted">今日激活码使用量</span><div class="metric">{{ data.todayActivationUsage }}</div></section>
      <section class="panel"><span class="muted">今日手机号申请量</span><div class="metric">{{ data.todayPhoneRequests }}</div></section>
      <section class="panel"><span class="muted">今日验证码接收量</span><div class="metric">{{ data.todaySmsReceived }}</div></section>
      <section class="panel"><span class="muted">API 成功率</span><div class="metric">{{ data.providerSuccessRate }}%</div></section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive } from 'vue';
import { http } from '../../api/http';

const data = reactive({ todayActivationUsage: 0, todayPhoneRequests: 0, todaySmsReceived: 0, providerSuccessRate: 0 });
async function load() {
  Object.assign(data, (await http.get('/admin/dashboard')).data);
}
onMounted(load);
</script>
