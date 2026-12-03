/**
 * Store limitado para NodeCache (node-cache@5).
 *
 * O node-cache não faz eviction: com `maxKeys` definido, `set()` lança
 * ECACHEFULL ao lotar. Este helper captura a falha, descarta os ~10% de
 * entradas mais antigas (ordem de inserção = ordem cronológica) e tenta
 * gravar de novo — nunca propaga erro para o chamador.
 *
 * Uso: caches que guardam dados descartáveis (ex: mensagens para retry do Baileys).
 *
 * @param {import("node-cache")} cache Instância NodeCache com maxKeys configurado
 * @param {string} key Chave
 * @param {any} value Valor
 * @param {number} maxKeys Mesmo limite informado na criação do cache
 */
export function storeBounded(cache, key, value, maxKeys) {
  try {
    cache.set(key, value);
    return;
  } catch {
    // Lote cheio: liberta espaço removendo os mais antigos e tenta uma vez mais
  }

  try {
    const keys = cache.keys();
    const drop = Math.max(1, Math.ceil(maxKeys / 10));
    for (const oldKey of keys.slice(0, drop)) {
      // node-cache expõe apenas del() — não existe delete()
      cache.del(oldKey);
    }
    cache.set(key, value);
  } catch {
    // Se ainda assim falhar, segue sem cache: o consumidor trata ausência normalmente
  }
}
