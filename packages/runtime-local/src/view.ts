import type { DeepReadonly } from '@incrementa/core';

/** Live read-only handles. Targets are empty, never the engine's transaction drafts. */
export function liveView<S extends object>(current: () => S): DeepReadonly<S> {
  const readonly = (): never => { throw new TypeError('Session views are read-only; use dispatch()'); };
  const wrap = (read: () => unknown, array: boolean): object => {
    const children = new Map<PropertyKey, { array: boolean; value: object }>();
    const target = array ? [] : {};
    return new Proxy(target, {
      get(_target, key, receiver) {
        const source = read();
        if (!source || typeof source !== 'object') return undefined;
        const value: unknown = Reflect.get(source, key, receiver);
        if (!value || typeof value !== 'object') return value;
        const isArray = Array.isArray(value);
        let child = children.get(key);
        if (!child || child.array !== isArray) {
          child = { array: isArray, value: wrap(() => {
            const parent = read();
            return parent && typeof parent === 'object' ? Reflect.get(parent, key) : undefined;
          }, isArray) };
          children.set(key, child);
        }
        return child.value;
      },
      has(_target, key) {
        const source = read();
        return !!source && typeof source === 'object' && Reflect.has(source, key);
      },
      ownKeys() {
        const source = read();
        return source && typeof source === 'object' ? Reflect.ownKeys(source) : array ? ['length'] : [];
      },
      getOwnPropertyDescriptor(_target, key) {
        const source = read();
        const descriptor = source && typeof source === 'object' ? Reflect.getOwnPropertyDescriptor(source, key) : undefined;
        if (array && key === 'length') return { value: descriptor?.value ?? 0, writable: true, enumerable: false, configurable: false };
        return descriptor ? { ...descriptor, configurable: true } : undefined;
      },
      set: readonly,
      deleteProperty: readonly,
      defineProperty: readonly,
      setPrototypeOf: readonly,
      preventExtensions: readonly,
    });
  };
  return wrap(current, false) as DeepReadonly<S>;
}
