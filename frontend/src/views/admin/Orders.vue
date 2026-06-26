<template>
  <div>
    <div class="toolbar">
      <h1 class="title">手机号订单</h1>
      <el-select v-model="status" clearable placeholder="状态筛选" style="width: 180px" @change="load">
        <el-option v-for="s in statuses" :key="s" :label="s" :value="s" />
      </el-select>
    </div>
    <el-table :data="items" border>
      <el-table-column prop="phoneNumber" label="手机号" min-width="140" />
      <el-table-column prop="serviceName" label="服务" />
      <el-table-column prop="status" label="状态"><template #default="{ row }"><el-tag>{{ row.status }}</el-tag></template></el-table-column>
      <el-table-column prop="verificationCode" label="验证码" />
      <el-table-column prop="smsContent" label="短信内容" min-width="260" show-overflow-tooltip />
      <el-table-column label="操作" width="120"><template #default="{ row }"><el-button size="small" @click="release(row)">释放</el-button></template></el-table-column>
    </el-table>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { ElMessage } from 'element-plus';
import { http } from '../../api/http';

const statuses = ['waiting_sms', 'received', 'expired', 'cancelled', 'failed'];
const status = ref('');
const items = ref<any[]>([]);
async function load() { items.value = (await http.get('/admin/orders', { params: { status: status.value || undefined } })).data; }
async function release(row: any) { await http.post(`/admin/orders/${row.id}/release`); ElMessage.success('已释放'); load(); }
onMounted(load);
</script>
