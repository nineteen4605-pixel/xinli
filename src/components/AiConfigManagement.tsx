import React, { useState, useEffect } from 'react';
import { Form, Input, Select, Button, message, Tag, Tooltip, Card as AntCard, Alert } from 'antd';
import { Eye, EyeOff, Clipboard, Sparkles, Key, CheckCircle, AlertTriangle, ShieldCheck, Cpu, RefreshCw, Info, Globe, Server, Zap, Lock, Bot } from 'lucide-react';
import { axiosInstance, getAuthData } from '../App';

const Option = Select.Option as any;
const Card = AntCard as any;
const { TextArea } = Input;

const PROVIDER_NAMES: Record<string, string> = {
  deepseek: 'DeepSeek 深度求索',
  doubao: '火山引擎 豆包 (Doubao)',
  siliconflow: '硅基流动 SiliconFlow',
  gemini: 'Google Gemini',
  custom: '自定义兼容接口 (OpenAI Compatible)'
};

const PROVIDER_DEFAULTS: Record<string, { model: string; baseUrl: string }> = {
  deepseek: {
    model: 'deepseek-chat',
    baseUrl: 'https://api.deepseek.com',
  },
  doubao: {
    model: 'ep-YOUR-ENDPOINT-ID',
    baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
  },
  siliconflow: {
    model: 'deepseek-ai/DeepSeek-V3',
    baseUrl: 'https://api.siliconflow.cn/v1',
  },
  gemini: {
    model: 'gemini-flash-latest',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai/',
  },
  custom: {
    model: 'gpt-3.5-turbo',
    baseUrl: 'https://api.openai.com/v1',
  },
};

const DEFAULT_SYSTEM_PROMPT = `你是一位资深中小学生心理咨询专家与中小学心理健康量表评估诊断师。请根据提供的学生姓名、年级班级、测评量表类型、得分为依据，进行专业、温和、客观的深度心理评估。

输出结构要求：
1. 风险等级评估与结论 (明确指出：低风险 / 中度关注 / 高危预警)
2. 3个核心心理表现提炼 (如睡眠障碍、情绪低落、学业压力)
3. 2句轻量化干预话术建议 (供心理老师或班主任跟进使用)
4. 结尾包含免责声明`;

function isDoubaoPlaceholder(modelStr?: string): boolean {
  if (!modelStr) return true;
  const upper = modelStr.trim().toUpperCase();
  return upper.includes('YOUR-ENDPOINT-ID') ||
         upper.includes('2026XXXXXX') ||
         upper.includes('YOUR-ENDPOINT') ||
         upper.includes('XXXXXX');
}

export default function AiConfigManagement() {
  const [form] = Form.useForm();
  const [showApiKey, setShowApiKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [selectedProvider, setSelectedProvider] = useState('deepseek');
  const [currentModel, setCurrentModel] = useState('');
  const [hasExistingKey, setHasExistingKey] = useState(false);
  const [maskedKey, setMaskedKey] = useState('');
  const [testResult, setTestResult] = useState<{ status: 'success' | 'error'; msg: string } | null>(null);
  const [isConfigured, setIsConfigured] = useState(false);

  const authData = getAuthData();
  const userRole = authData.user?.role;
  const isReadOnly = userRole === 'moral_leader';

  useEffect(() => {
    // 安全策略：主动清理浏览器 LocalStorage 中的旧遗留敏感密钥
    try {
      localStorage.removeItem('ai_config');
    } catch (e) {}

    // Load config strictly from server MySQL
    axiosInstance.get('/ai-config')
      .then(res => {
        if (res.data) {
          const provider = res.data.provider || 'deepseek';
          const defaults = PROVIDER_DEFAULTS[provider] || PROVIDER_DEFAULTS.deepseek;
          setSelectedProvider(provider);
          let loadedBaseUrl = res.data.baseUrl || defaults.baseUrl;
          let loadedModel = res.data.selectedModel || defaults.model;
          setCurrentModel(loadedModel);
          if (provider === 'gemini') {
            if (!loadedBaseUrl || !loadedBaseUrl.includes('/openai')) {
              loadedBaseUrl = 'https://generativelanguage.googleapis.com/v1beta/openai/';
            }
            if (!loadedModel || loadedModel === 'gemini-1.5-flash' || loadedModel === 'gemini-2.5-flash') {
              loadedModel = 'gemini-flash-latest';
            }
          }
          if (res.data.isConfigured !== undefined) {
            setIsConfigured(Boolean(res.data.isConfigured));
          } else if (res.data.hasKey) {
            setIsConfigured(true);
          }
          if (res.data.hasKey) {
            setHasExistingKey(true);
            setMaskedKey(res.data.apiKeyMasked || '已配置 (已安全加密存储)');
          } else {
            setHasExistingKey(false);
            setMaskedKey('');
          }
          form.setFieldsValue({
            provider: provider,
            apiKey: '',
            selectedModel: loadedModel,
            baseUrl: loadedBaseUrl,
            systemPrompt: res.data.systemPrompt || DEFAULT_SYSTEM_PROMPT
          });
        }
      })
      .catch((err) => {
        message.error('获取 AI 配置失败，请检查网络或管理员登录状态');
      });
  }, [form]);

  const handleProviderChange = (provider: string) => {
    setSelectedProvider(provider);
    const defaults = PROVIDER_DEFAULTS[provider];
    if (defaults) {
      setCurrentModel(defaults.model);
      if (provider === 'gemini') {
        form.setFieldsValue({
          selectedModel: 'gemini-flash-latest',
          baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai/'
        });
      } else {
        form.setFieldsValue({
          selectedModel: defaults.model,
          baseUrl: defaults.baseUrl
        });
      }
    }
  };

  const handlePasteApiKey = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        form.setFieldValue('apiKey', text.trim());
        message.success('已成功从剪贴板粘贴 API Key！');
      }
    } catch (err) {
      message.error('无法读取剪贴板，请手动粘贴');
    }
  };

  const handleTestConnection = async () => {
    if (isReadOnly) {
      message.warning('当前角色（德育处主任）仅具备 AI 配置查阅权限，不可执行连通性测试');
      return;
    }
    try {
      const values = await form.validateFields(['provider', 'selectedModel', 'baseUrl']);
      const currentApiKey = (form.getFieldValue('apiKey') || '').trim();
      if (!currentApiKey && !hasExistingKey) {
        message.warning('请先输入 API Key 再进行测试！');
        return;
      }

      if (values.provider === 'doubao' && isDoubaoPlaceholder(values.selectedModel)) {
        const warningMsg = '提示：豆包模型需要填入火山引擎后台创建的真实 Endpoint ID（格式如 ep-20260813123456-abcde）。';
        message.warning(warningMsg);
        setTestResult({ status: 'error', msg: warningMsg });
        return;
      }

      setTesting(true);
      setTestResult(null);

      try {
        const payload: any = {
          provider: values.provider,
          selectedModel: values.selectedModel,
          baseUrl: values.baseUrl
        };
        if (currentApiKey) {
          payload.apiKey = currentApiKey;
        }

        const res = await axiosInstance.post('/ai/test', payload);
        if (res.data && res.data.success) {
          const msgText = res.data.message || 'API 连接成功！';
          setTestResult({ status: 'success', msg: msgText });
          message.success(msgText);
        } else {
          const errMsg = res.data?.error || '连接测试失败，请检查配置参数';
          setTestResult({ status: 'error', msg: errMsg });
          message.error(errMsg);
        }
      } catch (backendErr: any) {
        let errMsg = '连接测试异常，请检查网络设置或 Key 有效性';
        if (backendErr.response?.data?.error) {
          const rawErr = backendErr.response.data.error;
          errMsg = typeof rawErr === 'string' ? rawErr : (rawErr.message || JSON.stringify(rawErr));
        } else if (backendErr.message) {
          errMsg = backendErr.message;
        }

        setTestResult({ status: 'error', msg: errMsg });
        message.error(errMsg);
      }
    } catch (err: any) {
      if (err.message && !err.errorFields) {
        message.error(err.message);
      }
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async (values: any) => {
    if (isReadOnly) {
      message.warning('当前角色（德育处主任）仅具备 AI 配置查阅权限，不可修改');
      return;
    }
    if (values.provider === 'doubao' && isDoubaoPlaceholder(values.selectedModel)) {
      const warningMsg = '提示：豆包模型需要填入火山引擎后台创建的真实 Endpoint ID（格式如 ep-20260813123456-abcde）。';
      message.warning(warningMsg);
      setTestResult({ status: 'error', msg: warningMsg });
      return;
    }

    setSaving(true);
    try {
      const payload: any = {
        provider: values.provider,
        baseUrl: values.baseUrl,
        selectedModel: values.selectedModel,
        systemPrompt: values.systemPrompt
      };
      if (values.apiKey && values.apiKey.trim().length > 0) {
        payload.apiKey = values.apiKey.trim();
      }
      await axiosInstance.post('/ai-config', payload);
      message.success('AI 参数配置已成功持久化至服务器数据库！');
      setIsConfigured(true);
      if (values.apiKey) {
        setHasExistingKey(true);
        form.setFieldValue('apiKey', '');
      }
    } catch (err: any) {
      message.error(err.response?.data?.error || '保存配置失败，请稍后重试');
    } finally {
      setSaving(false);
    }
  };

  if (userRole === 'moral_leader') {
    return (
      <div className="p-6 max-w-5xl mx-auto space-y-6">
        {/* Header Banner */}
        <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white rounded-2xl p-6 shadow-xl border border-indigo-500/30 relative overflow-hidden">
          <div className="absolute right-0 top-0 bottom-0 opacity-10 pointer-events-none flex items-center pr-6">
            <Cpu size={160} className="text-cyan-400" />
          </div>
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-3 mb-2">
                <span className="p-2 bg-cyan-500/20 rounded-xl text-cyan-400 border border-cyan-500/30">
                  <Sparkles size={22} />
                </span>
                <h2 className="text-2xl font-bold text-white tracking-wide">AI 服务配置状态</h2>
                <Tag color="orange" className="font-mono font-bold text-xs px-2.5 py-0.5 rounded-full border-amber-400/40">
                  德育管理角色（只读查阅）
                </Tag>
                <Tag color={isConfigured ? 'green' : 'default'} className="font-mono font-bold text-xs px-2.5 py-0.5 rounded-full">
                  {isConfigured ? '● AI 服务已配置就绪' : '○ AI 服务未配置'}
                </Tag>
              </div>
              <p className="text-slate-300 text-xs sm:text-sm max-w-2xl leading-relaxed">
                德育管理角色：AI 服务配置仅供查看，修改由系统管理员完成。
              </p>
            </div>
            <div className="shrink-0 flex items-center gap-2 bg-slate-800/80 backdrop-blur px-4 py-2.5 rounded-xl border border-slate-700/80 text-xs text-cyan-300 font-mono">
              <ShieldCheck size={16} className="text-emerald-400" />
              <span>RBAC 权限隔离保护生效中</span>
            </div>
          </div>
        </div>

        {/* Dedicated Read-Only Status Card */}
        <Card className="rounded-2xl border border-white/10 shadow-sm p-6 bg-slate-900/60">
          <div className="space-y-6">
            <div className="flex items-center gap-3 pb-4 border-b border-white/10">
              <div className="p-2 bg-indigo-500/20 text-indigo-400 rounded-xl">
                <Bot size={20} />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">AI 服务运行配置信息</h3>
                <p className="text-xs text-slate-400">德育管理角色：AI 服务配置仅供查看，修改由系统管理员完成。</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-white/[0.03] p-4 rounded-xl border border-white/10 space-y-1.5">
                <div className="text-xs text-slate-400 font-medium">AI 服务供应商</div>
                <div className="text-base font-semibold text-white">
                  {PROVIDER_NAMES[selectedProvider] || selectedProvider || 'DeepSeek 深度求索'}
                </div>
              </div>

              <div className="bg-white/[0.03] p-4 rounded-xl border border-white/10 space-y-1.5">
                <div className="text-xs text-slate-400 font-medium">当前模型</div>
                <div className="text-base font-semibold text-white font-mono">
                  {currentModel || '未设置'}
                </div>
              </div>

              <div className="bg-white/[0.03] p-4 rounded-xl border border-white/10 space-y-1.5">
                <div className="text-xs text-slate-400 font-medium">配置状态</div>
                <div className="text-base font-semibold">
                  {isConfigured ? (
                    <span className="text-emerald-400 flex items-center gap-1.5">
                      <CheckCircle size={16} className="text-emerald-400" /> 已配置就绪
                    </span>
                  ) : (
                    <span className="text-slate-400 flex items-center gap-1.5">
                      ○ 未配置
                    </span>
                  )}
                </div>
              </div>
            </div>

            <Alert
              type="info"
              showIcon
              icon={<Lock size={16} />}
              message="德育管理角色权限说明"
              description="德育管理角色：AI 服务配置仅供查看，修改由系统管理员完成。API 密钥、接口地址及系统提示词等技术敏感参数仅向系统管理员开放。"
              className="rounded-xl border-indigo-500/30 bg-indigo-500/10 text-indigo-200 text-xs"
            />
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white rounded-2xl p-6 shadow-xl border border-indigo-500/30 relative overflow-hidden">
        <div className="absolute right-0 top-0 bottom-0 opacity-10 pointer-events-none flex items-center pr-6">
          <Cpu size={160} className="text-cyan-400" />
        </div>
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <span className="p-2 bg-cyan-500/20 rounded-xl text-cyan-400 border border-cyan-500/30">
                <Sparkles size={22} />
              </span>
              <h2 className="text-2xl font-bold text-white tracking-wide">AI 密钥与模型便捷设置中心</h2>
              <Tag color={isReadOnly ? "orange" : "cyan"} className="font-mono font-bold text-xs px-2.5 py-0.5 rounded-full border-cyan-400/40">
                {isReadOnly ? '德育处主任（只读查阅）' : '仅超级管理员可配置'}
              </Tag>
              <Tag color={isConfigured ? 'green' : 'default'} className="font-mono font-bold text-xs px-2.5 py-0.5 rounded-full">
                {isConfigured ? '● AI 服务已配置就绪' : '○ AI 服务未配置'}
              </Tag>
            </div>
            <p className="text-slate-300 text-xs sm:text-sm max-w-2xl leading-relaxed">
              在此配置大语言模型（DeepSeek / 豆包 / 硅基流动 / Gemini 等）密钥参数。系统对密钥实行<strong>权限隔离保护</strong>，心理老师与班主任可在测评结果页【点击一键生成 AI 智能解读】，但无法直接调阅或修改底层 Key。
            </p>
          </div>
          <div className="shrink-0 flex items-center gap-2 bg-slate-800/80 backdrop-blur px-4 py-2.5 rounded-xl border border-slate-700/80 text-xs text-cyan-300 font-mono">
            <ShieldCheck size={16} className="text-emerald-400" />
            <span>RBAC 权限隔离机制已就绪</span>
          </div>
        </div>
      </div>

      {/* Read-Only Warning for moral_leader */}
      {isReadOnly && (
        <Alert
          type="warning"
          showIcon
          icon={<Lock size={18} />}
          message="AI 配置查阅模式"
          description="当前角色（德育处主任）仅具备 AI 配置查阅权限，不可修改。真实密钥与接口敏感参数受系统严格加密隔离保护。"
          className="rounded-2xl border-amber-500/30 bg-amber-500/10 text-amber-200"
        />
      )}

      {/* Notice & Guidance Card */}
      <div className="bg-gradient-to-r from-amber-500/10 via-orange-500/10 to-indigo-500/10 border border-amber-500/20 rounded-2xl p-5 text-slate-200 space-y-3">
        <div className="flex items-center gap-2.5 font-bold text-white text-sm sm:text-base border-b border-amber-500/20 pb-2">
          <span className="p-1.5 bg-amber-500/20 text-amber-300 rounded-lg">
            <Info size={18} />
          </span>
          <span>国内网络访问与模型配置说明指南</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 text-xs text-slate-300 leading-relaxed">
          <div className="bg-white/[0.04] p-3.5 rounded-xl border border-white/10 space-y-1 shadow-2xs">
            <div className="font-bold text-indigo-300 flex items-center gap-1.5">
              <Zap size={14} className="text-amber-400" />
              1. 国内网络首选模型
            </div>
            <p className="text-slate-400">
              推荐优先选用 <strong>DeepSeek</strong>、<strong>豆包 Doubao (火山引擎)</strong> 或 <strong>硅基流动</strong>，国内节点直连，响应极速且稳定。
            </p>
          </div>

          <div className="bg-white/[0.04] p-3.5 rounded-xl border border-white/10 space-y-1 shadow-2xs">
            <div className="font-bold text-emerald-300 flex items-center gap-1.5">
              <Globe size={14} className="text-emerald-400" />
              2. Gemini 新加坡代理
            </div>
            <p className="text-slate-400">
              本系统后台部署于 Cloud Run 新加坡/海外节点，Gemini 通过官方 OpenAI 兼容代理 Endpoint (<code>/v1beta/openai/</code>) 实现直连，无需自建代理。
            </p>
          </div>

          <div className="bg-white/[0.04] p-3.5 rounded-xl border border-white/10 space-y-1 shadow-2xs">
            <div className="font-bold text-amber-300 flex items-center gap-1.5">
              <Server size={14} className="text-amber-400" />
              3. 豆包 (Doubao) 配置注意
            </div>
            <p className="text-slate-400">
              豆包模型的【模型名称】请填写在火山方舟控制台创建的 <strong>推理接入点 ID</strong> (Endpoint ID，如 <code>ep-2025xxxxxx-xxxxx</code>)。
            </p>
          </div>
        </div>
      </div>

      {/* Main Settings Form */}
      <Card className="rounded-2xl border border-white/10 shadow-sm p-2 sm:p-4 bg-slate-900/60">
        <Form
          form={form}
          layout="vertical"
          onFinish={handleSave}
          initialValues={{
            provider: 'deepseek',
            selectedModel: 'deepseek-chat',
            baseUrl: 'https://api.deepseek.com',
            systemPrompt: DEFAULT_SYSTEM_PROMPT
          }}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Provider Selection */}
            <Form.Item
              name="provider"
              label={<span className="font-bold text-white text-sm">1. AI 服务商选择 (Provider)</span>}
              rules={[{ required: true, message: '请选择 AI 服务商' }]}
            >
              <Select size="large" onChange={handleProviderChange} disabled={isReadOnly} className="rounded-xl">
                <Option value="deepseek">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white">DeepSeek 深度求索</span>
                    <Tag color="blue" className="mr-0 font-bold font-mono">国内推荐首选</Tag>
                  </div>
                </Option>
                <Option value="doubao">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white">豆包 Doubao (火山引擎)</span>
                    <Tag color="orange" className="mr-0 font-bold font-mono">火山引擎</Tag>
                  </div>
                </Option>
                <Option value="siliconflow">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white">硅基流动 SiliconFlow</span>
                    <Tag color="purple" className="mr-0 font-bold font-mono">多模型托管</Tag>
                  </div>
                </Option>
                <Option value="gemini">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white">Google Gemini</span>
                    <Tag color="green" className="mr-0 font-bold font-mono">新加坡/海外代理</Tag>
                  </div>
                </Option>
                <Option value="custom">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white">自定义 OpenAI 兼容接口</span>
                    <Tag color="default" className="mr-0 font-mono">OpenAI Proxy</Tag>
                  </div>
                </Option>
              </Select>
            </Form.Item>

            {/* Model Selection */}
            <Form.Item
              name="selectedModel"
              label={<span className="font-bold text-white text-sm">2. 模型选择 (Model)</span>}
              rules={[
                { required: true, message: '请输入或选择模型名称' },
                {
                  validator: (_, value) => {
                    const p = form.getFieldValue('provider');
                    if (p === 'doubao' && isDoubaoPlaceholder(value)) {
                      return Promise.reject(new Error('提示：豆包模型需要填入火山引擎后台创建的真实 Endpoint ID（格式如 ep-20260813123456-abcde）。'));
                    }
                    return Promise.resolve();
                  }
                }
              ]}
            >
              <div>
                <Input
                  disabled={isReadOnly}
                  size="large"
                  placeholder={
                    selectedProvider === 'doubao'
                      ? '请填入火山引擎控制台生成的 Endpoint ID (如 ep-2026...)'
                      : '例如: deepseek-chat, gemini-1.5-flash'
                  }
                  prefix={<Cpu size={16} className="text-slate-400 mr-1" />}
                  className="rounded-xl font-mono text-sm"
                />
                {selectedProvider === 'doubao' && !isReadOnly && (
                  <div className="mt-2 text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 p-2.5 rounded-xl flex items-start gap-2 shadow-2xs">
                    <AlertTriangle size={15} className="text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold">豆包 (Doubao) 配置提示：</span>
                      <p className="text-amber-400 mt-0.5">
                        提示：豆包模型需要填入火山引擎后台创建的真实 Endpoint ID（格式如 <code>ep-20260813123456-abcde</code>）。
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </Form.Item>
          </div>

          {/* API Key Input Field */}
          <Form.Item
            name="apiKey"
            label={
              <div className="flex items-center justify-between w-full">
                <span className="font-bold text-white text-sm flex items-center gap-1.5">
                  <Key size={16} className="text-amber-500" />
                  3. API Key 密钥配置
                </span>
                <span className="text-xs text-slate-400 font-normal">
                  {isReadOnly ? '权限隔离保护' : 'AES-256-GCM 后端加密存储，不可逆明文导出'}
                </span>
              </div>
            }
            rules={isReadOnly || hasExistingKey ? [] : [{ required: true, message: '请输入 API Key' }]}
            extra={
              isReadOnly ? (
                <div className="mt-2 text-xs flex items-center gap-2 text-amber-300 bg-amber-500/20 border border-amber-500/30 px-3 py-1.5 rounded-lg">
                  <span className="inline-block w-2 h-2 rounded-full bg-amber-400" />
                  <span>当前角色具备只读权限，真实密钥受系统严格加密隔离，不可调阅。</span>
                </div>
              ) : hasExistingKey ? (
                <div className="mt-2 text-xs flex items-center gap-2 text-emerald-300 bg-emerald-500/20 border border-emerald-500/30 px-3 py-1.5 rounded-lg">
                  <span className="inline-block w-2 h-2 rounded-full bg-emerald-400" />
                  <span>数据库已加密配置有效密钥（掩码：<code className="font-mono font-bold text-emerald-300">{maskedKey}</code>）。如无需修改请留空，输入新内容将覆盖现有密钥。</span>
                </div>
              ) : undefined
            }
          >
            <div className="flex items-center gap-2">
              <Input
                disabled={isReadOnly}
                type={isReadOnly ? 'text' : (showApiKey ? 'text' : 'password')}
                size="large"
                placeholder={isReadOnly ? "•••••••••••••••••••••••• (已脱敏保护)" : (hasExistingKey ? "已配置加密密钥，留空保持现状，输入新 Key 则更新" : "请输入 API Key (如 sk-... 或 AIzaSy...)")}
                className="rounded-xl font-mono text-sm tracking-wide bg-white/5"
              />
              {!isReadOnly && (
                <>
                  <Tooltip title={showApiKey ? '隐藏明文' : '显示明文'}>
                    <Button
                      size="large"
                      type="default"
                      onClick={() => setShowApiKey(!showApiKey)}
                      icon={showApiKey ? <EyeOff size={16} /> : <Eye size={16} />}
                      className="rounded-xl border-white/10"
                    />
                  </Tooltip>
                  <Tooltip title="一键从剪贴板粘贴">
                    <Button
                      size="large"
                      type="default"
                      onClick={handlePasteApiKey}
                      icon={<Clipboard size={16} />}
                      className="rounded-xl border-white/10 text-indigo-400 font-medium"
                    >
                      粘贴
                    </Button>
                  </Tooltip>
                </>
              )}
            </div>
          </Form.Item>

          {/* API Base URL */}
          <Form.Item
            name="baseUrl"
            label={
              <span className="font-bold text-white text-sm">
                4. API Base URL (可选 / 国内代理或自定义地址)
              </span>
            }
          >
            <Input
              disabled={isReadOnly}
              size="large"
              placeholder={isReadOnly ? "[当前角色无权查看服务端接口地址]" : "例如: https://api.deepseek.com 或 https://ark.cn-beijing.volces.com/api/v3"}
              className="rounded-xl font-mono text-xs text-slate-300"
            />
          </Form.Item>

          {/* System Prompt Preset */}
          <Form.Item
            name="systemPrompt"
            label={
              <span className="font-bold text-white text-sm">
                5. 系统 Prompt 预设 (《心理测评专业分析提示词模版》)
              </span>
            }
            rules={isReadOnly ? [] : [{ required: true, message: '请输入系统 Prompt 预设' }]}
          >
            <TextArea
              disabled={isReadOnly}
              rows={5}
              className="rounded-xl font-mono text-xs leading-relaxed text-slate-200 bg-white/5 focus:bg-white/10 border-white/10"
              placeholder={isReadOnly ? "[当前角色无权查看系统Prompt预设]" : "预设专业心理评估 Prompt 模版..."}
            />
          </Form.Item>

          {/* Connectivity Test Status Alert */}
          {testResult && (
            <div
              className={`p-3.5 rounded-xl text-xs font-bold flex items-center gap-2 mb-6 border ${
                testResult.status === 'success'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-rose-50 text-rose-700 border-rose-200'
              }`}
            >
              {testResult.status === 'success' ? (
                <CheckCircle size={18} className="text-emerald-500 shrink-0" />
              ) : (
                <AlertTriangle size={18} className="text-rose-500 shrink-0" />
              )}
              <span>{testResult.msg}</span>
            </div>
          )}

          {/* Form Action Buttons */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-slate-100/10">
            {isReadOnly ? (
              <Tooltip title="当前角色（德育处主任）仅具备查阅权限，不可执行连通性测试">
                <Button
                  size="large"
                  type="default"
                  disabled
                  icon={<RefreshCw size={16} />}
                  className="rounded-xl opacity-50 cursor-not-allowed font-bold w-full sm:w-auto px-6 h-11"
                >
                  ⚡ 一键测试连接
                </Button>
              </Tooltip>
            ) : (
              <Button
                size="large"
                type="default"
                onClick={handleTestConnection}
                loading={testing}
                icon={<RefreshCw size={16} className={testing ? 'animate-spin' : ''} />}
                className="rounded-xl border-cyan-500 text-cyan-700 hover:bg-cyan-50 font-bold w-full sm:w-auto px-6 h-11"
              >
                ⚡ 一键测试连接
              </Button>
            )}

            {isReadOnly ? (
              <Tooltip title="当前角色（德育处主任）仅具备查阅权限，不可修改 AI 配置">
                <Button
                  size="large"
                  type="primary"
                  disabled
                  icon={<Sparkles size={16} />}
                  className="rounded-xl opacity-50 cursor-not-allowed font-bold w-full sm:w-auto px-10 h-11"
                >
                  💾 保存 AI 参数配置
                </Button>
              </Tooltip>
            ) : (
              <Button
                size="large"
                type="primary"
                htmlType="submit"
                loading={saving}
                icon={<Sparkles size={16} />}
                className="rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-700 hover:to-cyan-700 font-bold w-full sm:w-auto px-10 h-11 shadow-md hover:shadow-lg transition-all"
              >
                💾 保存 AI 参数配置
              </Button>
            )}
          </div>
        </Form>
      </Card>
    </div>
  );
}

