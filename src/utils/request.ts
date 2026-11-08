import axios, {
  AxiosInstance,
  AxiosRequestConfig,
  AxiosResponse,
  InternalAxiosRequestConfig,
  AxiosError
} from 'axios';
import { message, Modal } from 'antd';
import { ApiResponse } from '../types';

let isRelogging = false;

// 创建 Axios 实例
const service: AxiosInstance = axios.create({
  baseURL: (import.meta as any).env?.VITE_API_BASE_URL || '/api',
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json;charset=utf-8'
  }
});

// 清理登录状态并引导重新登录
export const handleUnauthorized = (errorMessage?: string) => {
  if (isRelogging) return;
  isRelogging = true;

  localStorage.removeItem('token');
  localStorage.removeItem('user');

  Modal.warning({
    title: '登录已失效',
    content: errorMessage || '您的登录凭证已过期或无效，请重新登录。',
    okText: '重新登录',
    onOk: () => {
      isRelogging = false;
      window.location.reload();
    },
    onCancel: () => {
      isRelogging = false;
    }
  });
};

// 请求拦截器
service.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = localStorage.getItem('token');
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error: AxiosError) => {
    console.error('Request interceptor error:', error);
    return Promise.reject(error);
  }
);

// 响应拦截器
service.interceptors.response.use(
  (response: AxiosResponse) => {
    const res = response.data;

    // 如果没有返回数据，直接返回
    if (res === undefined || res === null) {
      return response;
    }

    // 兼容标准包装格式: { code: 200, data: ..., message: ... }
    if (typeof res === 'object' && res !== null && 'code' in res) {
      const apiRes = res as ApiResponse;
      
      // 401 登录过期
      if (apiRes.code === 401) {
        handleUnauthorized(apiRes.message);
        return Promise.reject(new Error(apiRes.message || '未授权，请重新登录'));
      }

      // 业务错误状态码 (非 200 且非 0)
      if (apiRes.code !== 200 && apiRes.code !== 0 && apiRes.code !== 201) {
        const errorMsg = apiRes.message || '系统请求异常';
        message.error(errorMsg);
        return Promise.reject(new Error(errorMsg));
      }

      // 返回实际业务数据或完整包装响应
      return res;
    }

    // 直接返回原始数据 (例如直接返回数组或对象)
    return res;
  },
  (error: AxiosError<any>) => {
    console.error('Response error:', error);

    if (error.response) {
      const status = error.response.status;
      const data = error.response.data;
      const errorMsg =
        data?.message || data?.error || error.message || `请求失败 (${status})`;

      if (status === 401) {
        if (data?.errorCode === 'AI_PROVIDER_ERROR') {
          message.error(errorMsg);
        } else {
          handleUnauthorized(errorMsg);
        }
      } else if (status === 403) {
        message.error(data?.message || '暂无权限访问该资源');
      } else if (status === 404) {
        message.error(data?.message || '请求的资源不存在');
      } else if (status >= 500) {
        message.error(data?.message || '服务器内部错误，请联系管理员');
      } else {
        message.error(errorMsg);
      }
    } else if (error.message.includes('timeout')) {
      message.error('网络请求超时，请检查网络后重试');
    } else {
      message.error('网络连接异常，请检查网络设置');
    }

    return Promise.reject(error);
  }
);

// 封装快捷通用请求方法
export const request = {
  get<T = any>(url: string, config?: AxiosRequestConfig): Promise<T> {
    return service.get(url, config);
  },

  post<T = any>(url: string, data?: any, config?: AxiosRequestConfig): Promise<T> {
    return service.post(url, data, config);
  },

  put<T = any>(url: string, data?: any, config?: AxiosRequestConfig): Promise<T> {
    return service.put(url, data, config);
  },

  patch<T = any>(url: string, data?: any, config?: AxiosRequestConfig): Promise<T> {
    return service.patch(url, data, config);
  },

  delete<T = any>(url: string, config?: AxiosRequestConfig): Promise<T> {
    return service.delete(url, config);
  }
};

export default service;
