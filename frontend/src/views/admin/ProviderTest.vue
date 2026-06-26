<template>
  <div>
    <div class="toolbar">
      <div>
        <h1 class="title">第三方 API 测试</h1>
        <p class="muted">直接调用当前 Provider，不创建平台订单，不消耗激活码额度。</p>
      </div>
      <el-tag type="warning">仅管理员测试</el-tag>
    </div>

    <div class="api-grid">
      <section class="panel">
        <h2>获取手机号</h2>
        <el-form :model="form" label-position="top">
          <el-form-item label="服务代码">
            <el-select
              v-model="form.serviceName"
              filterable
              allow-create
              default-first-option
              clearable
              placeholder="选择或输入服务代码，例如 dr"
              style="width: 100%"
            >
              <el-option
                v-for="service in serviceOptions"
                :key="service"
                :label="serviceLabel(service)"
                :value="service"
              />
            </el-select>
            <p class="hint">常用：dr = OpenAI / ChatGPT，tg = Telegram。也可以直接输入 HeroSMS 服务代码。</p>
          </el-form-item>
          <el-form-item label="国家/地区">
            <el-select v-model="form.country" filterable placeholder="选择国家/地区" style="width: 100%">
              <el-option
                v-for="country in countries"
                :key="country.id"
                :label="`${country.chn} / ${country.eng} / ID ${country.id}`"
                :value="country.id"
              />
            </el-select>
            <p class="hint">越南 ID 10，奥地利 ID 50。当前余额较低时建议用南非 ID 31 测试。</p>
          </el-form-item>
          <el-form-item label="运营商">
            <el-input v-model="form.operator" clearable placeholder="可为空，例如 tele2,beeline" />
          </el-form-item>
          <el-form-item label="最大价格">
            <el-input-number v-model="form.maxPrice" :min="0" :step="0.001" :precision="4" controls-position="right" />
          </el-form-item>
          <el-alert
            v-if="priceInfo"
            class="price-alert"
            type="success"
            :closable="false"
            show-icon
          >
            <template #title>
              HeroSMS 实时价格 {{ priceInfo.cost }}，库存 {{ priceInfo.count }}，物理库存 {{ priceInfo.physicalCount }}
            </template>
          </el-alert>
          <el-alert
            v-else
            class="price-alert"
            type="warning"
            :closable="false"
            show-icon
            :title="priceLoading ? '正在获取实时价格...' : '当前国家没有该服务价格，请更换服务代码或国家。'"
          />
          <div class="quick-actions">
            <el-button size="small" :disabled="!priceInfo" @click="fillCurrentPrice">填入当前价格</el-button>
            <el-button size="small" :loading="priceLoading" @click="loadPrices">刷新实时价格</el-button>
            <span v-if="priceFetchedAt" class="hint inline-hint">更新时间 {{ formatTime(priceFetchedAt) }}</span>
          </div>
          <p class="hint request-line">HeroSMS 查询参数：action=getPrices&service={{ normalizedServiceName }}&country={{ form.country }}</p>
          <el-button type="primary" :loading="requesting" @click="requestPhone">获取手机号</el-button>
        </el-form>
      </section>

      <section class="panel">
        <div class="section-head">
          <h2>最低价格</h2>
          <el-button size="small" :loading="lowestLoading" @click="loadLowestPrices">刷新</el-button>
        </div>
        <p class="hint lowest-hint">按当前服务代码逐个国家查询 HeroSMS，结果缓存 60 秒。</p>
        <el-empty v-if="lowestPrices.length === 0" :description="lowestLoading ? '正在查询最低价格' : '暂无最低价格数据'" :image-size="60" />
        <div v-else class="lowest-list">
          <button
            v-for="item in lowestOptions"
            :key="item.country.id"
            class="lowest-item"
            type="button"
            @click="selectLowestOption(item)"
          >
            <span>{{ item.country.chn }} / {{ item.country.eng }}</span>
            <strong>{{ item.price.cost }}</strong>
            <small>库存 {{ item.price.count }} / 物理 {{ item.price.physicalCount }}</small>
          </button>
        </div>
        <p v-if="lowestFetchedAt" class="hint">更新时间 {{ formatTime(lowestFetchedAt) }}</p>
      </section>

      <section class="panel">
        <h2>当前测试号码</h2>
        <el-empty v-if="!order.providerOrderId" description="还没有测试订单" />
        <template v-else>
          <p class="muted">Provider Order ID</p>
          <div class="code-box compact">
            <span>{{ order.providerOrderId }}</span>
            <el-button :icon="CopyDocument" circle @click="copy(order.providerOrderId)" />
          </div>
          <p class="muted spacing">手机号</p>
          <div class="code-box compact">
            <span>{{ order.phoneNumber }}</span>
            <el-button :icon="CopyDocument" circle @click="copy(order.phoneNumber)" />
          </div>
          <p class="muted spacing">过期时间</p>
          <el-tag>{{ expiresAtText }}</el-tag>
          <div class="actions">
            <el-button :loading="checking" @click="checkSms">查询短信</el-button>
            <el-button type="danger" plain :loading="releasing" @click="releaseNumber">释放号码</el-button>
          </div>
        </template>
      </section>
    </div>

    <section class="panel result-panel">
      <div class="toolbar">
        <h2>响应结果</h2>
        <el-button :icon="CopyDocument" circle @click="copy(JSON.stringify(lastResponse, null, 2))" />
      </div>
      <el-alert
        v-if="errorMessage"
        class="response-alert"
        type="error"
        :title="errorMessage"
        show-icon
        :closable="false"
      />
      <pre class="response-box">{{ JSON.stringify(lastResponse, null, 2) }}</pre>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { CopyDocument } from '@element-plus/icons-vue';
import { ElMessage } from 'element-plus';
import dayjs from 'dayjs';
import { http } from '../../api/http';
import countries from '../../api/herosms-countries.json';
import services from '../../api/herosms-services.json';

type PriceInfo = { cost: number; count: number; physicalCount: number };

const form = reactive({
  serviceName: 'dr',
  country: 31,
  operator: '',
  maxPrice: 0.13
});

const order = reactive({
  providerOrderId: '',
  phoneNumber: '',
  expiredAt: ''
});

const requesting = ref(false);
const checking = ref(false);
const releasing = ref(false);
const priceLoading = ref(false);
const lowestLoading = ref(false);
const priceInfo = ref<PriceInfo | null>(null);
const priceFetchedAt = ref('');
const lowestFetchedAt = ref('');
const lowestPrices = ref<Array<{ countryId: number; price: PriceInfo }>>([]);
const errorMessage = ref('');
const lastResponse = ref<any>({});
let priceTimer: number | undefined;
const serviceOptions = services as string[];

const expiresAtText = computed(() => {
  if (!order.expiredAt) return '-';
  return dayjs(order.expiredAt).format('YYYY-MM-DD HH:mm:ss');
});

const normalizedServiceName = computed(() => form.serviceName.trim());

const countryMap = computed(() => new Map((countries as Array<{ id: number; chn: string; eng: string }>).map((country) => [country.id, country])));

const lowestOptions = computed(() =>
  lowestPrices.value
    .map((item) => {
      const country = countryMap.value.get(item.countryId);
      return country ? { country, price: item.price } : null;
    })
    .filter((item): item is { country: { id: number; chn: string; eng: string }; price: PriceInfo } => Boolean(item))
);

function serviceLabel(service: string) {
  const names: Record<string, string> = {
    dr: 'dr / OpenAI / ChatGPT',
    tg: 'tg / Telegram'
  };
  return names[service] ?? service;
}

async function loadPrices() {
  const serviceName = normalizedServiceName.value;
  if (!serviceName) {
    priceInfo.value = null;
    return;
  }
  priceLoading.value = true;
  try {
    const { data } = await http.get('/admin/provider-test/prices', {
      params: { serviceName, country: form.country }
    });
    priceInfo.value = data.current;
    priceFetchedAt.value = data.fetchedAt;
    lastResponse.value = {
      request: {
        provider: 'HeroSMS',
        action: 'getPrices',
        service: serviceName,
        country: form.country
      },
      response: data
    };
  } catch (error: any) {
    handleError(error);
    priceInfo.value = null;
  } finally {
    priceLoading.value = false;
  }
}

async function loadLowestPrices() {
  const serviceName = normalizedServiceName.value;
  if (!serviceName) {
    lowestPrices.value = [];
    return;
  }
  lowestLoading.value = true;
  try {
    const { data } = await http.get('/admin/provider-test/lowest-prices', {
      params: { serviceName }
    });
    lowestPrices.value = data.prices ?? [];
    lowestFetchedAt.value = data.fetchedAt;
    lastResponse.value = {
      request: {
        provider: 'HeroSMS',
        action: 'getPrices',
        service: serviceName,
        country: '1..204'
      },
      response: data
    };
  } catch (error: any) {
    handleError(error);
    lowestPrices.value = [];
  } finally {
    lowestLoading.value = false;
  }
}

async function requestPhone() {
  requesting.value = true;
  errorMessage.value = '';
  try {
    await loadPrices();
    if (!priceInfo.value) {
      throw new Error('当前国家没有实时价格，不能获取手机号');
    }
    if (priceInfo.value.physicalCount <= 0) {
      throw new Error(`当前国家物理库存为 ${priceInfo.value.physicalCount}，不能获取手机号`);
    }
    if (form.maxPrice > 0 && form.maxPrice < priceInfo.value.cost) {
      throw new Error(`最大价格 ${form.maxPrice} 低于实时价格 ${priceInfo.value.cost}`);
    }
    const payload: any = {
      serviceName: form.serviceName,
      country: form.country
    };
    if (form.operator) payload.operator = form.operator;
    if (form.maxPrice > 0) payload.maxPrice = form.maxPrice;
    const { data } = await http.post('/admin/provider-test/phone/request', payload);
    order.providerOrderId = data.providerOrderId;
    order.phoneNumber = data.phoneNumber;
    order.expiredAt = new Date(Date.now() + data.expiresInSeconds * 1000).toISOString();
    lastResponse.value = data;
    ElMessage.success('手机号获取成功');
  } catch (error: any) {
    handleError(error);
  } finally {
    requesting.value = false;
  }
}

async function checkSms() {
  if (!order.providerOrderId) return;
  checking.value = true;
  errorMessage.value = '';
  try {
    const { data } = await http.get(`/admin/provider-test/orders/${order.providerOrderId}/sms`);
    lastResponse.value = data;
    if (data.received) ElMessage.success('已收到短信');
    else ElMessage.info('还未收到短信');
  } catch (error: any) {
    handleError(error);
  } finally {
    checking.value = false;
  }
}

async function releaseNumber() {
  if (!order.providerOrderId) return;
  releasing.value = true;
  errorMessage.value = '';
  try {
    const { data } = await http.post(`/admin/provider-test/orders/${order.providerOrderId}/release`);
    lastResponse.value = data;
    ElMessage.success('号码已释放');
  } catch (error: any) {
    handleError(error);
  } finally {
    releasing.value = false;
  }
}

function handleError(error: any) {
  const message = error.response?.data?.error?.message ?? error.response?.data?.message ?? error.message ?? '请求失败';
  errorMessage.value = Array.isArray(message) ? message.join('; ') : message;
  lastResponse.value = error.response?.data ?? { message: errorMessage.value };
  ElMessage.error(errorMessage.value);
}

function copy(text: string) {
  navigator.clipboard.writeText(text);
  ElMessage.success('已复制');
}

function fillCurrentPrice() {
  if (!priceInfo.value) return;
  form.maxPrice = priceInfo.value.cost;
}

async function selectLowestOption(item: { country: { id: number }; price: PriceInfo }) {
  form.country = item.country.id;
  form.maxPrice = item.price.cost;
  await loadPrices();
}

function formatTime(value: string) {
  return dayjs(value).format('HH:mm:ss');
}

watch(
  () => [form.serviceName, form.country],
  () => {
    window.clearTimeout(priceTimer);
    priceTimer = window.setTimeout(loadPrices, 350);
  }
);

watch(
  () => form.serviceName,
  () => {
    lowestPrices.value = [];
    lowestFetchedAt.value = '';
  }
);

onMounted(() => {
  loadPrices();
  loadLowestPrices();
});
</script>

<style scoped>
.api-grid {
  display: grid;
  grid-template-columns: minmax(280px, 420px) minmax(260px, 340px) 1fr;
  gap: 16px;
}
.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 8px;
}
.section-head h2 {
  margin: 0;
}
h2 {
  margin: 0 0 16px;
  font-size: 18px;
}
.compact {
  font-size: 16px;
}
.spacing {
  margin-top: 16px;
}
.actions {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  margin-top: 18px;
}
.quick-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin: -4px 0 14px;
}
.inline-hint {
  margin: 0;
}
.request-line {
  margin: -2px 0 14px;
  word-break: break-all;
}
.price-alert {
  margin: -4px 0 14px;
}
.lowest-hint {
  margin: -4px 0 14px;
}
.lowest-list {
  display: grid;
  gap: 8px;
}
.lowest-item {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 6px 10px;
  align-items: center;
  width: 100%;
  padding: 10px;
  border: 1px solid #d8dee8;
  border-radius: 8px;
  background: #fff;
  text-align: left;
}
.lowest-item:hover {
  border-color: #409eff;
  background: #f4f8ff;
}
.lowest-item span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.lowest-item strong {
  color: #166534;
}
.lowest-item small {
  grid-column: 1 / -1;
  color: #64748b;
}
.result-panel {
  margin-top: 16px;
}
.response-alert {
  margin-bottom: 12px;
}
.response-box {
  min-height: 180px;
  overflow: auto;
  margin: 0;
  padding: 14px;
  border-radius: 8px;
  background: #0f172a;
  color: #e2e8f0;
  font-size: 13px;
  line-height: 1.6;
}
.hint {
  margin: 8px 0 0;
  color: #64748b;
  font-size: 12px;
  line-height: 1.5;
}
@media (max-width: 860px) {
  .api-grid {
    grid-template-columns: 1fr;
  }
}
</style>
