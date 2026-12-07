/**
 * DSH Client 端的本地类型声明。
 *
 * 已安装的 DSH 安装包里不带客户端包的 .d.ts（客户端包被静态打进 Web shell），
 * 所以插件工程自己声明用到的那一小块 API。只声明实际用到的字段，按需增补。
 */
import type { ComponentType } from 'react'

/** `ctx.locale.bind(ns)` 返回的翻译函数。 */
export type Translate = (key: string) => string

export interface LocaleService {
  register(
    namespace: string,
    dictionaries: { zh: Record<string, string>; en: Record<string, string> },
  ): unknown
  bind(namespace: string): Translate
}

/** `ctx.slots.register` 的选项（只覆盖常用字段）。 */
export interface SlotRegistration {
  /** 槽位 key，必填。 */
  name: string
  /** list 类槽位的条目标识。 */
  id?: string
  /** 显示顺序。 */
  order?: number
  /** 可为 thunk，跟随当前语言。 */
  label?: string | (() => string)
  /** 字典 namespace，会给组件注入 t。 */
  locale?: string
  /** 业务面：返回值合并进组件 props。 */
  inject?: () => Record<string, unknown>
}

export interface SlotsService {
  /** 等槽位声明出现后再执行回调；声明塌陷时自动撤销。 */
  inject(slot: string, callback: () => unknown): unknown
  /** 唯一的注册 API，返回 disposer（绑定调用方 fiber）。 */
  register(
    options: SlotRegistration,
    component: ComponentType<Record<string, unknown>>,
  ): unknown
}

/** 客户端插件 apply() 拿到的 ctx 子集。没有 inject 对应服务时该字段不存在。 */
export interface ClientContext {
  effect(callback: () => unknown, label?: string): unknown
  locale?: LocaleService
  slots: SlotsService
}
