<template>
  <main class="client-page">
    <div class="client-shell">
      <section class="cdk-console">
        <div class="cdk-console-head">
          <div>
            <label class="input-label" for="cdk">CDK</label>
            <p class="message muted">{{ loginStateMessage }}</p>
          </div>
          <el-tag :type="clientToken ? 'success' : 'info'">{{ clientToken ? '已校验' : '待校验' }}</el-tag>
        </div>

        <div class="public-input-row">
          <el-input
            id="cdk"
            v-model="cdk"
            class="input"
            placeholder="SMS-XXXX-XXXX-XXXX"
            autocomplete="one-time-code"
            :disabled="hasActiveOrder"
            @keyup.enter="allocateNumber"
          />
          <el-button :icon="Key" plain :loading="validating" :disabled="!cdk || hasActiveOrder" @click="validateCdk">校验</el-button>
          <el-button type="primary" :icon="Phone" :loading="allocating" :disabled="(!cdk && !clientToken) || hasActiveOrder" @click="allocateNumber">分配号码</el-button>
        </div>

        <div class="tutorial-video-entry">
          <div>
            <strong>视频教程</strong>
            <span>从粘贴 CDK 到接收验证码</span>
          </div>
          <el-button :icon="VideoPlay" plain disabled>查看视频教程</el-button>
        </div>

        <div class="usage-guide">
          <div>
            <span class="usage-guide-title">使用步骤</span>
            <ol>
              <li>复制购买后收到的 CDK，粘贴到上方输入框。</li>
              <li>点击校验，或直接点击分配号码。</li>
              <li>复制页面显示的手机号。</li>
              <li>到授权测试场景填写该号码。</li>
              <li>返回接码页面等待验证码，收到后复制填写。</li>
            </ol>
          </div>
          <div>
            <span class="usage-guide-title">重要提示</span>
            <ul>
              <li>本平台仅限合法、授权的短信验证测试。</li>
              <li>号码有效期以供应商返回为准，页面会显示倒计时。</li>
              <li>该号码为一次性临时号码，不建议用于长期重要账号。</li>
              <li>如供应商无库存、余额不足或价格变化，页面会显示错误原因。</li>
            </ul>
          </div>
        </div>
      </section>

      <section class="workspace-grid">
        <article class="public-panel phone-stage">
          <div class="card-title">
            <div>
              <span class="section-eyebrow">Number</span>
              <h2>号码</h2>
            </div>
            <el-button v-if="order?.phoneNumber" :icon="CopyDocument" circle @click="copy(order.phoneNumber)" />
          </div>
          <div class="phone-display">
            <span class="phone-number-visual">{{ order?.phoneNumber ?? '-' }}</span>
          </div>
          <div class="info-grid">
            <div><span>有效倒计时</span><strong>{{ countdownText }}</strong></div>
            <div><span>到期时间</span><strong>{{ order?.expiredAt ? formatDate(order.expiredAt) : '-' }}</strong></div>
            <div><span>分配时间</span><strong>{{ order?.createdAt ? formatDate(order.createdAt) : '-' }}</strong></div>
            <div><span>有效期规则</span><strong>{{ order ? '供应商返回' : '-' }}</strong></div>
            <div><span>已等待</span><strong>{{ waitedText }}</strong></div>
            <div><span>状态</span><strong>{{ order?.status ?? '-' }}</strong></div>
          </div>
          <div class="live-sync-line" :class="{ active: order?.status === 'waiting_sms' }">
            <i aria-hidden="true"></i>
            <span>{{ order?.status ?? '未分配' }}</span>
          </div>
          <el-button v-if="hasActiveOrder" type="danger" plain @click="releaseOrder">释放号码</el-button>
        </article>

        <article class="public-panel otp-stage">
          <div class="card-title">
            <div>
              <span class="section-eyebrow">Code</span>
              <h2>验证码</h2>
            </div>
            <div class="reuse-toolbar">
              <span class="badge warning">实时监听</span>
              <el-button :icon="Refresh" plain :disabled="!order?.id" @click="refreshOrder">刷新</el-button>
            </div>
          </div>
          <div class="otp-terminal">
            <div class="terminal-bar"><i></i><i></i><i></i><span>listening</span></div>
            <div v-if="order?.verificationCode" class="otp-code">
              <span>{{ order.verificationCode }}</span>
              <el-button :icon="CopyDocument" circle @click="copy(order.verificationCode)" />
            </div>
            <div v-else class="otp-empty">
              <span>------</span>
              <small>{{ order?.id ? '等待短信同步' : '等待分配号码' }}</small>
            </div>
          </div>
          <el-input v-if="order?.smsContent" v-model="order.smsContent" type="textarea" :rows="4" readonly class="sms-content" />
          <div class="project-strip" aria-label="接码项目">
            <span class="project-dot"><CircleCheck /></span>
            <div><small>接码项目</small><strong>{{ projectName }}</strong></div>
            <div class="project-tags"><span>临时号码</span><span>{{ order ? '监听中' : '未分配' }}</span></div>
          </div>
        </article>
      </section>
    </div>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { CircleCheck, CopyDocument, Key, Phone, Refresh, VideoPlay } from '@element-plus/icons-vue';
import { ElMessage } from 'element-plus';
import dayjs from 'dayjs';
import { http } from '../../api/http';

const DEFAULT_LINK_ID = import.meta.env.VITE_CLIENT_DEFAULT_LINK_ID || 'abc123';
const DEFAULT_SERVICE = import.meta.env.VITE_CLIENT_DEFAULT_SERVICE || 'tg';
const projectName = import.meta.env.VITE_CLIENT_PROJECT_NAME || DEFAULT_SERVICE.toUpperCase();

const cdk = ref('');
const clientToken = ref(localStorage.getItem('client_token') ?? '');
const order = ref<any>(null);
const validating = ref(false);
const allocating = ref(false);
const now = ref(Date.now());
let timer: number | undefined;

const loginStateMessage = computed(() => {
  if (order.value?.id) return '号码已分配，正在监听验证码';
  if (clientToken.value) return 'CDK 已校验，可以分配号码';
  return '请输入 CDK';
});

const hasActiveOrder = computed(() => {
  if (!order.value?.id) return false;
  return !['cancelled', 'expired', 'failed'].includes(order.value.status);
});

const countdownText = computed(() => {
  if (!order.value?.expiredAt) return '-';
  const seconds = Math.max(0, Math.floor((new Date(order.value.expiredAt).getTime() - now.value) / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
});

const waitedText = computed(() => {
  if (!order.value?.createdAt) return '-';
  const seconds = Math.max(0, Math.floor((now.value - new Date(order.value.createdAt).getTime()) / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
});

async function validateCdk() {
  validating.value = true;
  try {
    await loginWithCdk();
    ElMessage.success('CDK 校验成功');
    await loadCurrent();
  } catch (error: any) {
    showError(error, 'CDK 校验失败');
  } finally {
    validating.value = false;
  }
}

async function allocateNumber() {
  allocating.value = true;
  try {
    if (!clientToken.value) await loginWithCdk();
    const { data } = await http.post('/client/phone/request', { serviceName: DEFAULT_SERVICE });
    order.value = data;
    ElMessage.success('手机号已分配');
  } catch (error: any) {
    showError(error, '分配号码失败');
  } finally {
    allocating.value = false;
  }
}

async function loginWithCdk() {
  const { data } = await http.post('/client/login', { linkId: DEFAULT_LINK_ID, code: cdk.value.trim() });
  clientToken.value = data.token;
  localStorage.setItem('client_token', data.token);
  localStorage.removeItem('admin_token');
}

async function loadCurrent() {
  if (!clientToken.value) return;
  try {
    const { data } = await http.get('/client/orders/current');
    order.value = data?.id ? data : null;
    if (order.value?.id) {
      const res = await http.get(`/client/orders/${order.value.id}/sms`);
      Object.assign(order.value, res.data);
    }
  } catch {
    localStorage.removeItem('client_token');
    clientToken.value = '';
  }
}

async function refreshOrder() {
  await loadCurrent();
  ElMessage.success('已刷新');
}

async function releaseOrder() {
  if (!order.value?.id) return;
  try {
    await http.post(`/client/orders/${order.value.id}/release`);
    order.value = null;
    ElMessage.success('号码已释放');
  } catch (error: any) {
    showError(error, '释放失败');
  }
}

function showError(error: any, fallback: string) {
  const message = error.response?.data?.error?.message ?? error.response?.data?.message ?? fallback;
  ElMessage.error(Array.isArray(message) ? message.join('; ') : message);
}

function copy(text: string) {
  navigator.clipboard.writeText(text);
  ElMessage.success('已复制');
}

function formatDate(value: string) {
  return dayjs(value).format('YYYY-MM-DD HH:mm:ss');
}

onMounted(async () => {
  await loadCurrent();
  timer = window.setInterval(() => {
    now.value = Date.now();
    loadCurrent();
  }, 5000);
});

onUnmounted(() => timer && window.clearInterval(timer));
</script>

<style scoped>
.client-page { min-height: 100vh; background: #f4f7fb; color: #17202a; }
.client-shell { max-width: 1180px; margin: 0 auto; padding: 22px; }
.cdk-console, .public-panel { background: #fff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 18px; box-shadow: 0 12px 34px rgba(15, 23, 42, .06); }
.cdk-console-head, .card-title, .reuse-toolbar, .project-strip { display: flex; align-items: center; justify-content: space-between; gap: 14px; }
.input-label { font-weight: 700; }
.message { margin: 4px 0 0; }
.muted { color: #64748b; }
.section-eyebrow { color: #64748b; font-size: 12px; font-weight: 700; text-transform: uppercase; }
h2 { margin: 0; }
.public-input-row { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 10px; margin-top: 14px; }
.tutorial-video-entry { display: flex; justify-content: space-between; gap: 12px; margin-top: 16px; padding: 12px; border-radius: 8px; background: #f8fafc; }
.tutorial-video-entry span { display: block; color: #64748b; font-size: 13px; }
.usage-guide { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-top: 16px; }
.usage-guide-title { font-weight: 700; }
.usage-guide li { margin: 6px 0; color: #475569; }
.workspace-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-top: 16px; }
.phone-display { display: grid; place-items: center; min-height: 118px; margin: 14px 0; border-radius: 8px; background: #0f172a; color: #fff; }
.phone-number-visual { font-size: 34px; font-weight: 800; letter-spacing: 0; }
.info-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; }
.info-grid div { padding: 10px; border-radius: 8px; background: #f8fafc; }
.info-grid span { display: block; color: #64748b; font-size: 12px; }
.live-sync-line { display: flex; align-items: center; gap: 8px; margin: 14px 0; color: #64748b; }
.live-sync-line i { width: 8px; height: 8px; border-radius: 999px; background: #94a3b8; }
.live-sync-line.active i { background: #22c55e; }
.badge { border-radius: 999px; padding: 4px 8px; font-size: 12px; background: #fef3c7; color: #92400e; }
.otp-terminal { overflow: hidden; border-radius: 8px; background: #0f172a; color: #dbeafe; }
.terminal-bar { display: flex; align-items: center; gap: 6px; padding: 10px; border-bottom: 1px solid rgba(255,255,255,.08); }
.terminal-bar i { width: 9px; height: 9px; border-radius: 999px; background: #94a3b8; }
.terminal-bar span { margin-left: auto; color: #94a3b8; font-size: 12px; }
.otp-empty, .otp-code { display: grid; place-items: center; min-height: 164px; }
.otp-empty span, .otp-code span { font-size: 42px; font-weight: 800; letter-spacing: 0; }
.otp-empty small { color: #94a3b8; }
.project-strip { margin-top: 14px; justify-content: flex-start; }
.project-dot { display: grid; place-items: center; width: 36px; height: 36px; border-radius: 8px; background: #eff6ff; color: #2563eb; }
.project-tags { margin-left: auto; display: flex; gap: 8px; flex-wrap: wrap; }
.project-tags span { padding: 4px 8px; border-radius: 999px; background: #f1f5f9; color: #475569; font-size: 12px; }
.sms-content { margin-top: 12px; }
@media (max-width: 860px) {
  .public-input-row, .usage-guide, .workspace-grid { grid-template-columns: 1fr; }
  .phone-number-visual { font-size: 24px; }
}
</style>
