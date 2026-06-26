<template>
  <div>
    <div class="toolbar"><h1 class="title">审计与风控日志</h1><el-button @click="load">刷新</el-button></div>
    <el-tabs>
      <el-tab-pane label="风控日志"><LogTable :items="logs.security" /></el-tab-pane>
      <el-tab-pane label="第三方 API"><LogTable :items="logs.provider" /></el-tab-pane>
      <el-tab-pane label="管理员操作"><LogTable :items="logs.admin" /></el-tab-pane>
    </el-tabs>
  </div>
</template>

<script setup lang="ts">
import { PropType, defineComponent, h, onMounted, reactive } from 'vue';
import { ElTable, ElTableColumn } from 'element-plus';
import { http } from '../../api/http';

const logs = reactive({ security: [], provider: [], admin: [] });
async function load() { Object.assign(logs, (await http.get('/admin/logs')).data); }
onMounted(load);

const LogTable = defineComponent({
  props: { items: { type: Array as PropType<any[]>, required: true } },
  setup(props) {
    return () => h(ElTable, { data: props.items, border: true }, () => [
      h(ElTableColumn, { prop: 'type', label: '类型', minWidth: 160 }),
      h(ElTableColumn, { prop: 'status', label: '状态', width: 110, formatter: (row: any) => row.status }),
      h(ElTableColumn, { prop: 'ip', label: 'IP', width: 140 }),
      h(ElTableColumn, { prop: 'createdAt', label: '时间', minWidth: 170 })
    ]);
  }
});
</script>
