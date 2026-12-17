// 引入 vitest 测试接口
import { describe, it, expect } from 'vitest';
// 引入经典代理类
import { ClassicProxy } from '../promise/classic';
// 引入内存代理类
import { MemoryProxy } from '../promise/memory';

// 创建最小可用的数据源对象
function createStore(overrides = {}) {
  // 数据源对象，包含代理配置
  const store = {
    // 列表数据
    data: [],
    // 请求状态
    isLoading: false,
    // 代理配置
    proxy: {
      // 代理类型
      type: 'promise.classic',
      // 数据读取配置
      reader: {
        // 数据根节点
        rootProperty: 'data',
        // 成功标识节点
        successProperty: 'success',
        // 数据总数节点
        totalProperty: 'total',
        // 失败消息节点
        messageProperty: 'message'
      },
      // 发送请求时是否清除空数据
      clearEmptyParams: true,
      // 排序字段名称
      sortParam: 'orderBy',
      // 排序方式字段名称
      directionParam: 'orderSort',
      // 模拟请求函数
      requestFun: () => Promise.resolve({ success: true, data: [], total: 0 })
    }
  };
  // 合并测试自定义配置
  Object.assign(store.proxy, overrides);
  // 返回数据源对象
  return store;
}

// 参数处理测试
describe('BaseProxy.getLoadParams', () => {
  it('新参数覆盖默认参数并清除空值', () => {
    // 创建经典代理
    const proxy = new ClassicProxy(createStore());
    // 设置默认参数
    proxy.proxy.defaultParams = { a: 1, b: 'x' };
    // 处理请求参数
    const params = proxy.getLoadParams({ a: 2, c: '' });
    // 新参数覆盖同名默认参数，空值被清除
    expect(params).toEqual({ a: 2, b: 'x' });
    // 参数被存储到 extraParams 供重载使用
    expect(proxy.proxy.extraParams).toEqual({ a: 2, b: 'x', c: '' });
  });
});

// 删除后刷新测试
describe('ClassicProxy.refresh', () => {
  it('删除后当前页无数据时页码回退', async () => {
    // 创建经典代理
    const proxy = new ClassicProxy(createStore());
    // 模拟位于第3页、每页10条、总数21条
    proxy.proxy.page = 3;
    proxy.proxy.pageSize = 10;
    proxy.proxy.total = 21;
    // 模拟删除2条数据后刷新
    await proxy.refresh({ state: 2, delCount: 2 });
    // 删除后总数19条，第3页已无数据，页码应回退到2
    expect(proxy.proxy.page).toBe(2);
  });
});

// 内存分页测试
describe('MemoryProxy.memoryPagination', () => {
  it('按页码截取内存数据并返回总数', () => {
    // 创建内存代理
    const proxy = new MemoryProxy(createStore({ type: 'promise.memory' }));
    // 准备25条内存数据
    proxy.store.pgingData = Array.from({ length: 25 }, (item, index) => ({ id: index }));
    // 设置每页10条，查看第2页
    proxy.proxy.pageSize = 10;
    proxy.proxy.page = 2;
    // 执行内存分页
    const result = proxy.memoryPagination();
    // 第2页应有10条数据
    expect(result.data.length).toBe(10);
    // 第2页首条数据 id 应为10
    expect(result.data[0].id).toBe(10);
    // 总数为内存数据总数
    expect(result.total).toBe(25);
  });

  it('第1页时按排序配置重新排序', () => {
    // 创建内存代理
    const proxy = new MemoryProxy(createStore({ type: 'promise.memory' }));
    // 准备乱序内存数据
    proxy.store.pgingData = [{ id: 1 }, { id: 3 }, { id: 2 }];
    // 设置降序排序配置
    proxy.proxy.sortData = { orderBy: 'id', orderSort: 'desc' };
    // 页码为1触发重新排序
    proxy.proxy.page = 1;
    proxy.proxy.pageSize = 10;
    // 执行内存分页
    const result = proxy.memoryPagination();
    // 首条数据应为最大 id
    expect(result.data[0].id).toBe(3);
  });
});

// 业务失败消息透传测试
describe('BaseProxy.readData', () => {
  it('业务失败时透传后端返回的失败消息', async () => {
    // 创建经典代理，模拟后端返回业务失败
    const proxy = new ClassicProxy(createStore({
      requestFun: () => Promise.resolve({ success: false, message: '自定义失败消息' })
    }));
    // 断言拒绝结果保留后端消息并带业务失败标记
    await expect(proxy.readData(proxy.proxy)).rejects.toEqual({
      isBusinessError: true,
      message: '自定义失败消息'
    });
  });

  it('请求异常时保留原始错误并返回兜底提示', async () => {
    // 创建经典代理，模拟网络异常
    const proxy = new ClassicProxy(createStore({
      requestFun: () => Promise.reject(new Error('timeout'))
    }));
    // 断言拒绝结果包含兜底提示与原始错误对象
    const result = await proxy.readData(proxy.proxy).catch((error) => error);
    // 兜底提示文案
    expect(result.message).toBe('您的网络不佳,请检查您的网络');
    // 原始错误对象被保留在 error 字段
    expect(result.error.message).toBe('timeout');
  });
});
