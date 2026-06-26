<template>
  <div>
    <div class="toolbar">
      <h1 class="title">激活码管理</h1>
      <el-button type="primary" @click="dialog = true">新建</el-button>
    </div>
    <el-table :data="items" border>
      <el-table-column prop="code" label="激活码" min-width="150" />
      <el-table-column prop="accessLink.slug" label="链接" />
      <el-table-column prop="status" label="状态">
        <template #default="{ row }"><el-tag :type="row.status === 'active' ? 'success' : 'danger'">{{ row.status }}</el-tag></template>
      </el-table-column>
      <el-table-column prop="usedCount" label="使用" width="80" />
      <el-table-column prop="maxPhoneCount" label="号码额度" width="100" />
      <el-table-column prop="expiredAt" label="过期时间" min-width="170" />
      <el-table-column label="操作" width="180">
        <template #default="{ row }">
          <el-button size="small" @click="disable(row)">禁用</el-button>
          <el-button size="small" type="danger" @click="remove(row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-dialog v-model="dialog" title="新建激活码" width="520px">
      <el-form :model="form" label-position="top">
        <el-form-item label="访问链接 ID"><el-input v-model="form.accessLinkSlug" /></el-form-item>
        <el-form-item label="服务类型，逗号分隔"><el-input v-model="servicesText" /></el-form-item>
        <el-form-item label="有效期"><el-date-picker v-model="form.expiredAt" type="datetime" value-format="YYYY-MM-DDTHH:mm:ss.000Z" /></el-form-item>
        <div class="grid">
          <el-form-item label="最大使用次数"><el-input-number v-model="form.maxUsageCount" :min="1" /></el-form-item>
          <el-form-item label="手机号数量"><el-input-number v-model="form.maxPhoneCount" :min="1" /></el-form-item>
          <el-form-item label="短信数量"><el-input-number v-model="form.maxSmsCount" :min="1" /></el-form-item>
        </div>
      </el-form>
      <template #footer>
        <el-button @click="dialog = false">取消</el-button>
        <el-button type="primary" @click="create">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { ElMessage } from 'element-plus';
import { http } from '../../api/http';

const items = ref<any[]>([]);
const dialog = ref(false);
const servicesText = ref('tg');
const form = reactive({ accessLinkSlug: 'abc123', maxUsageCount: 1, expiredAt: new Date(Date.now() + 7 * 86400_000).toISOString(), maxPhoneCount: 3, maxSmsCount: 3 });

async function load() { items.value = (await http.get('/admin/activation-codes')).data; }
async function create() {
  await http.post('/admin/activation-codes', { ...form, allowedServices: servicesText.value.split(',').map((s) => s.trim()).filter(Boolean) });
  dialog.value = false;
  ElMessage.success('已创建');
  load();
}
async function disable(row: any) { await http.patch(`/admin/activation-codes/${row.id}`, { status: 'disabled' }); load(); }
async function remove(row: any) { await http.delete(`/admin/activation-codes/${row.id}`); load(); }
onMounted(load);
</script>
