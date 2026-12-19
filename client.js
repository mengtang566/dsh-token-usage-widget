/**
 * Client half of dsh-token-usage-widget (plain JavaScript, no JSX).
 *
 * - Sidebar foot box (`sidebar.footer.action`): today's token total, opens
 *   the drill-down panel.
 * - Drill-down panel (`shell.overlay`): per-provider -> per-model usage for
 *   today, with a "用量统计" button that opens the full statistics dialog.
 * - Statistics dialog (`shell.overlay`): time range picker (当天 / 近24小时 /
 *   近7天 / 近14天 / 近30天 / 全部), summary (请求数 / 消耗 Tokens / 缓存命中率)
 *   and a bar chart (by hour for 当天+近24小时, by day otherwise) with hover
 *   tooltips showing exact token usage.
 *
 * Data comes from the Host half's JSON route (/token-usage/summary).
 */
window.__ModuleLoader__.load({
  id: 'dsh-token-usage-widget',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const NS = 'token-usage-widget';

    // ---------------------------------------------------------------- styles

    const CSS = `
.tuw-box{display:inline-flex;align-items:center;gap:6px;border:1px solid transparent;border-radius:var(--dsw-radius-md,8px);background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;padding:0 6px;height:28px;font:inherit;box-sizing:border-box}
.tuw-box:hover{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-2)}
.tuw-box.tuw-active{color:var(--dsw-alias-brand-primary);background:var(--dsw-alias-bg-layer-2)}
.tuw-box:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.tuw-box-wide{height:34px;padding:0 8px}
.tuw-box-rail{width:28px;justify-content:center;padding:0}
.tuw-box-text{display:flex;flex-direction:column;align-items:flex-start;line-height:1.2;min-width:0}
.tuw-box-caption{font-size:10px;color:var(--dsw-alias-label-secondary);letter-spacing:.04em;white-space:nowrap}
.tuw-box-value{font-size:12px;font-weight:600;color:var(--dsw-alias-label-primary);font-variant-numeric:tabular-nums;white-space:nowrap}
.tuw-box-segments{display:flex;width:38px;height:3px;border-radius:2px;overflow:hidden;background:var(--dsw-alias-bg-layer-2);flex:none}
.tuw-seg{display:block;height:100%;min-width:2px}
.tuw-layer{position:fixed;inset:0;z-index:1000;pointer-events:none}
.tuw-backdrop{position:absolute;inset:0;pointer-events:auto}
.tuw-panel{position:absolute;left:12px;bottom:12px;width:300px;max-height:min(62vh,520px);display:flex;flex-direction:column;pointer-events:auto;background:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-label-primary);border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md,10px);box-shadow:0 8px 30px color-mix(in srgb,var(--dsw-alias-label-primary) 18%,transparent);font-size:13px;overflow:hidden}
.tuw-head{display:flex;align-items:flex-start;gap:8px;padding:12px 12px 8px;flex:none}
.tuw-head-text{flex:1;min-width:0}
.tuw-title{font-size:13px;font-weight:600}
.tuw-sub{font-size:11px;color:var(--dsw-alias-label-secondary);margin-top:2px}
.tuw-total{font-size:16px;font-weight:700;font-variant-numeric:tabular-nums}
.tuw-close{flex:none;width:24px;height:24px;display:inline-flex;align-items:center;justify-content:center;border:none;border-radius:var(--dsw-radius-sm,6px);background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;font:inherit;font-size:14px;line-height:1}
.tuw-close:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.tuw-providers{overflow-y:auto;flex:1;min-height:0;padding:2px 0 6px}
.tuw-provider{display:flex;align-items:center;gap:8px;width:100%;padding:8px 12px;background:none;border:none;color:inherit;font:inherit;cursor:pointer;text-align:left}
.tuw-provider:hover{background:var(--dsw-alias-bg-layer-2)}
.tuw-dot{width:8px;height:8px;border-radius:50%;flex:none}
.tuw-provider-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tuw-provider-sub{font-size:11px;color:var(--dsw-alias-label-secondary);margin-top:1px}
.tuw-provider-total{font-weight:600;font-variant-numeric:tabular-nums;flex:none}
.tuw-caret{flex:none;color:var(--dsw-alias-label-secondary);font-size:12px;transition:transform .15s ease}
.tuw-caret.tuw-open{transform:rotate(90deg)}
.tuw-models{background:var(--dsw-alias-bg-layer-1);border-top:1px solid var(--dsw-alias-border-l1);border-bottom:1px solid var(--dsw-alias-border-l1)}
.tuw-model{padding:6px 12px 6px 28px;display:flex;flex-direction:column;gap:2px}
.tuw-model+.tuw-model{border-top:1px dashed var(--dsw-alias-border-l1)}
.tuw-model-head{display:flex;justify-content:space-between;gap:8px}
.tuw-model-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tuw-model-total{font-weight:600;font-variant-numeric:tabular-nums;flex:none}
.tuw-model-detail{font-size:11px;color:var(--dsw-alias-label-secondary)}
.tuw-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 12px;font-size:11px;color:var(--dsw-alias-label-secondary);border-top:1px solid var(--dsw-alias-border-l1);flex:none;font-variant-numeric:tabular-nums}
.tuw-stats-btn{flex:none;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:inherit;font-size:11px;padding:3px 10px;cursor:pointer}
.tuw-stats-btn:hover{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-brand-primary)}
.tuw-empty{padding:26px 12px;text-align:center;color:var(--dsw-alias-label-secondary)}
.tuw-error{padding:18px 12px;text-align:center;color:var(--dsw-alias-state-error-primary)}
.tuw-layer-modal{position:fixed;inset:0;z-index:1100;pointer-events:none}
.tuw-modal-backdrop{position:absolute;inset:0;background:color-mix(in srgb,var(--dsw-alias-label-primary) 30%,transparent);pointer-events:auto}
.tuw-modal{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(720px,calc(100vw - 48px));max-height:min(84vh,700px);display:flex;flex-direction:column;pointer-events:auto;background:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-label-primary);border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md,10px);box-shadow:0 12px 44px color-mix(in srgb,var(--dsw-alias-label-primary) 22%,transparent);font-size:13px;overflow:hidden}
.tuw-modal-head{display:flex;align-items:center;gap:8px;padding:14px 16px 10px;flex:none}
.tuw-modal-title{flex:1;font-size:14px;font-weight:600}
.tuw-ranges{display:flex;gap:6px;flex-wrap:wrap;padding:0 16px 12px;flex:none}
.tuw-range{border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;padding:4px 12px;cursor:pointer}
.tuw-range:hover{color:var(--dsw-alias-label-primary)}
.tuw-range.tuw-on{background:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-label-primary);color:var(--dsw-alias-bg-base)}
.tuw-summary{display:flex;gap:12px;padding:2px 16px 14px;border-bottom:1px solid var(--dsw-alias-border-l1);flex:none}
.tuw-sum{flex:1;min-width:0}
.tuw-sum-label{font-size:11px;color:var(--dsw-alias-label-secondary)}
.tuw-sum-value{font-size:20px;font-weight:700;font-variant-numeric:tabular-nums;margin-top:2px;white-space:nowrap}
.tuw-sum-sub{font-size:11px;color:var(--dsw-alias-label-secondary);margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tuw-chartbox{padding:12px 16px 8px;flex:1;min-height:220px;display:flex;flex-direction:column}
.tuw-chart-title{font-size:12px;color:var(--dsw-alias-label-secondary);margin-bottom:8px}
.tuw-heat-caption{font-size:11px;color:var(--dsw-alias-label-secondary);margin:-4px 0 10px}
.tuw-chart{display:flex;gap:8px;flex:1;min-height:180px}
.tuw-yaxis{display:flex;flex-direction:column;justify-content:space-between;width:46px;flex:none;text-align:right;font-size:10px;color:var(--dsw-alias-label-secondary);padding-bottom:18px;font-variant-numeric:tabular-nums}
.tuw-plot{position:relative;flex:1;min-width:0;display:flex;flex-direction:column}
.tuw-grid{position:absolute;left:0;right:0;height:1px;background:var(--dsw-alias-border-l1)}
.tuw-bars{position:relative;flex:1;display:flex;align-items:flex-end;justify-content:center;gap:3px;min-height:0}
.tuw-bar{flex:1 1 0;max-width:26px;min-width:3px;border-radius:3px 3px 0 0;background:var(--dsw-alias-brand-primary);opacity:.8;cursor:default}
.tuw-bar:hover{opacity:1}
.tuw-bar.tuw-zero{opacity:.16}
.tuw-xaxis{position:relative;height:18px;flex:none;margin-top:2px;font-size:10px;color:var(--dsw-alias-label-secondary)}
.tuw-xlabel{position:absolute;transform:translateX(-50%);white-space:nowrap;font-variant-numeric:tabular-nums}
.tuw-heat{flex:1;min-height:0;overflow-x:hidden;padding:0 0 2px 34px;box-sizing:border-box}
.tuw-heat-body{position:relative;display:flex;flex-direction:column;width:100%;min-width:0}
.tuw-heat-months{position:relative;height:16px;font-size:10px;color:var(--dsw-alias-label-secondary)}
.tuw-heat-month{position:absolute;transform:translateX(2px);white-space:nowrap}
.tuw-heat-month.tuw-end{transform:none}
.tuw-heat-range{font-size:11px;color:var(--dsw-alias-label-secondary);margin:0 0 8px;font-variant-numeric:tabular-nums}
.tuw-heat-weeks{position:relative;flex:1;display:flex;min-width:0}
.tuw-heat-col{flex:1 1 0;max-width:18px;display:flex;flex-direction:column;gap:2px;min-width:0;padding-right:2px;box-sizing:border-box}
.tuw-heat-col:last-child{padding-right:0}
.tuw-heat-dowlabel{position:absolute;left:-32px;width:28px;text-align:right;font-size:10px;color:var(--dsw-alias-label-secondary);transform:translateY(-50%);line-height:1;pointer-events:none}
.tuw-cell{width:100%;aspect-ratio:1/1;height:auto;border-radius:3px;background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l1);flex:none}
.tuw-cell.tuw-l1{background:#a5f3fc;border-color:transparent}
.tuw-cell.tuw-l2{background:#22d3ee;border-color:transparent}
.tuw-cell.tuw-l3{background:#3b82f6;border-color:transparent}
.tuw-cell.tuw-l4{background:#1d4ed8;border-color:transparent}
.tuw-cell:hover{outline:1px solid var(--dsw-alias-border-l2)}
.tuw-heat-legend{display:flex;align-items:center;justify-content:flex-end;gap:3px;margin-top:8px;font-size:10px;color:var(--dsw-alias-label-secondary)}
.tuw-heat-legend .tuw-cell{width:10px;height:10px}
.tuw-tip{position:fixed;z-index:1200;pointer-events:none;background:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-label-primary);border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-sm,6px);box-shadow:0 6px 20px color-mix(in srgb,var(--dsw-alias-label-primary) 16%,transparent);padding:8px 10px;font-size:11px;line-height:1.5;font-variant-numeric:tabular-nums}
.tuw-tip-title{font-weight:600;margin-bottom:2px}
`;

    const STYLE_TAG_ID = 'dsh-token-usage-widget/styles';
    if (typeof document !== 'undefined' && document.querySelector('style[data-plugin-css=' + JSON.stringify(STYLE_TAG_ID) + ']') === null) {
      const tag = document.createElement('style');
      tag.dataset.plugin = 'dsh-token-usage-widget';
      tag.dataset.pluginCss = STYLE_TAG_ID;
      tag.textContent = CSS;
      document.head.appendChild(tag);
    }

    // ---------------------------------------------------------------- locale

    // 界面一律使用中文：同一套中文字典注册到所有语言键，任何应用语言下都解析到中文。
    const ZH_DICT = {
      'footer.tooltip': '今日 Token 用量',
      'footer.caption': '今日用量',
      'panel.title': '今日 Token 用量',
      'panel.empty': '今天还没有模型用量记录',
      'panel.loading': '加载中…',
      'panel.error': '用量数据加载失败',
      'panel.requests': '{n} 次请求',
      'panel.models': '{n} 个模型',
      'panel.input': '输入',
      'panel.output': '输出',
      'panel.cacheRead': '缓存读',
      'panel.cacheWrite': '缓存写',
      'panel.reasoning': '推理',
      'panel.updated': '更新于 {t}',
      'panel.close': '关闭',
      'stats.button': '用量统计 ›',
      'stats.title': '用量统计',
      'stats.range.today': '当天',
      'stats.range.24h': '近24小时',
      'stats.range.7d': '近7天',
      'stats.range.14d': '近14天',
      'stats.range.30d': '近30天',
      'stats.range.all': '全部',
      'stats.totalRequests': '总请求数',
      'stats.totalTokens': '消耗 Tokens',
      'stats.hitRate': '缓存命中率',
      'stats.inOut': '输入 {i} · 输出 {o} · 缓存命中 {c}',
      'stats.noData': '该时间段暂无用量数据',
      'stats.tokens': 'Tokens',
      'stats.heatmapTitle': '用量热力图',
      'stats.heatmapCaption': '最近 {n} 周每日用量，颜色越深用量越多',
      'stats.less': '少',
      'stats.more': '多',
    };

    const DICTS = {
      en: ZH_DICT,
      'zh-CN': ZH_DICT,
      'zh-TW': ZH_DICT,
    };

    function interpolate(template, params) {
      return String(template == null ? '' : template).replace(/\{(\w+)\}/g, function (_, key) {
        return params && params[key] !== undefined ? String(params[key]) : '';
      });
    }

    // ---------------------------------------------------------------- usage data

    const ROUTE = '/token-usage/summary';

    const usageStore = (function () {
      let state = { snapshot: null, error: null, updatedAt: 0 };
      const listeners = new Set();
      let timer = null;
      let timerDisposer = null;
      let inflight = false;

      function emit() {
        for (const fn of Array.from(listeners)) {
          try {
            fn();
          } catch (error) {
            // a subscriber must not break the store
          }
        }
      }

      function refresh() {
        if (inflight) return Promise.resolve();
        inflight = true;
        return fetch(ROUTE, { cache: 'no-store' })
          .then(function (response) {
            if (!response.ok) throw new Error('HTTP ' + response.status);
            return response.json();
          })
          .then(function (snapshot) {
            state = { snapshot: snapshot, error: null, updatedAt: Date.now() };
            emit();
          })
          .catch(function (error) {
            state = { snapshot: state.snapshot, error: String(error), updatedAt: state.updatedAt };
            emit();
          })
          .finally(function () {
            inflight = false;
          });
      }

      function subscribe(fn) {
        listeners.add(fn);
        if (listeners.size === 1) {
          refresh();
          if (timer) timerDisposer = timer.interval(refresh, 4000);
        }
        return function () {
          listeners.delete(fn);
          if (listeners.size === 0 && timerDisposer) {
            timerDisposer();
            timerDisposer = null;
          }
        };
      }

      return {
        subscribe: subscribe,
        getSnapshot: function () {
          return state;
        },
        refresh: refresh,
        setTimer: function (t) {
          timer = t;
        },
      };
    })();

    const uiStore = (function () {
      let open = false;
      let modalOpen = false;
      const listeners = new Set();
      function publish() {
        for (const fn of Array.from(listeners)) fn();
      }
      return {
        getOpen: function () {
          return open;
        },
        setOpen: function (value) {
          if (open === value) return;
          open = value;
          publish();
        },
        getModalOpen: function () {
          return modalOpen;
        },
        setModalOpen: function (value) {
          if (modalOpen === value) return;
          modalOpen = value;
          publish();
        },
        subscribe: function (fn) {
          listeners.add(fn);
          return function () {
            listeners.delete(fn);
          };
        },
      };
    })();

    // ---------------------------------------------------------------- display helpers

    const PROVIDER_META = {
      deepseek: ['DeepSeek', '#4D6BFE'],
      kimi: ['Kimi', '#1E6FFF'],
      moonshot: ['Kimi · Moonshot', '#1E6FFF'],
      openai: ['OpenAI', '#10A37F'],
      anthropic: ['Anthropic', '#D97757'],
      qwen: ['通义千问', '#7C3AED'],
      alibaba: ['通义千问', '#7C3AED'],
      zhipu: ['智谱 GLM', '#3B68FF'],
      glm: ['智谱 GLM', '#3B68FF'],
      bigmodel: ['智谱 GLM', '#3B68FF'],
      doubao: ['豆包', '#3370FF'],
      volcengine: ['豆包 · 火山引擎', '#3370FF'],
      ark: ['火山方舟', '#3370FF'],
      minimax: ['MiniMax', '#00A6FF'],
      spark: ['讯飞星火', '#2D64F0'],
      iflytek: ['讯飞星火', '#2D64F0'],
      hunyuan: ['腾讯混元', '#0066FF'],
      tencent: ['腾讯混元', '#0066FF'],
      baichuan: ['百川智能', '#4D6BFE'],
      yi: ['零一万物', '#111827'],
      '01ai': ['零一万物', '#111827'],
      openrouter: ['OpenRouter', '#6366F1'],
      siliconflow: ['SiliconFlow', '#8B5CF6'],
      groq: ['Groq', '#F55036'],
      google: ['Google', '#1B72E8'],
      gemini: ['Gemini', '#1B72E8'],
      vertex: ['Vertex AI', '#1B72E8'],
      azure: ['Azure OpenAI', '#0078D4'],
      bedrock: ['AWS Bedrock', '#FF9900'],
      ollama: ['Ollama', '#10B981'],
      lmstudio: ['LM Studio', '#4D6BFE'],
    };

    function hashString(text) {
      let hash = 0;
      for (let i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) | 0;
      return Math.abs(hash);
    }

    function providerName(key) {
      const meta = PROVIDER_META[String(key).toLowerCase()];
      if (meta) return meta[0];
      const raw = String(key);
      return raw.charAt(0).toUpperCase() + raw.slice(1);
    }

    function providerColor(key) {
      const meta = PROVIDER_META[String(key).toLowerCase()];
      if (meta) return meta[1];
      return 'hsl(' + (hashString(String(key)) % 360) + ' 70% 55%)';
    }

    function humanize(value) {
      const n = Number(value) || 0;
      if (n >= 1e9) return (n / 1e9).toFixed(2).replace(/\.?0+$/, '') + 'B';
      if (n >= 1e6) return (n / 1e6).toFixed(2).replace(/\.?0+$/, '') + 'M';
      if (n >= 1e4) return (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
      return n.toLocaleString();
    }

    /** 中文万/亿格式化（坐标轴、汇总大数字）。 */
    function formatWan(value) {
      const n = Number(value) || 0;
      if (n >= 1e8) return (n / 1e8).toFixed(1).replace(/\.0$/, '') + '亿';
      if (n >= 1e4) return (n / 1e4).toFixed(1).replace(/\.0$/, '') + '万';
      return n.toLocaleString();
    }

    /** 汇总行大数字：亿优先、两位小数。 */
    function formatYi(value) {
      const n = Number(value) || 0;
      if (n >= 1e8) return (n / 1e8).toFixed(2).replace(/\.?0+$/, '') + ' 亿';
      if (n >= 1e4) return formatWan(n);
      return n.toLocaleString();
    }

    /** "2025年9月29日 – 2026年11月6日" */
    function formatRangeText(firstKey, lastKey) {
      const f = new Date(firstKey + 'T12:00:00');
      const l = new Date(lastKey + 'T12:00:00');
      return f.getFullYear() + '年' + (f.getMonth() + 1) + '月' + f.getDate() + '日 – ' + l.getFullYear() + '年' + (l.getMonth() + 1) + '月' + l.getDate() + '日';
    }

    function statsTotal(stats) {
      // 真实消耗 = 输入(缓存未命中) + 缓存读 + 缓存写 + 输出；reasoning 已包含在输出内。
      return (stats.input || 0) + (stats.output || 0) + (stats.cacheRead || 0) + (stats.cacheWrite || 0);
    }

    function pad2(n) {
      return n < 10 ? '0' + n : String(n);
    }

    function dayKeyOf(date) {
      return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate());
    }

    function hourKeyOf(date) {
      return dayKeyOf(date) + 'T' + pad2(date.getHours());
    }

    // ---------------------------------------------------------------- components

    function useLocaleForce(ctx) {
      const force = React.useReducer(function (x) {
        return x + 1;
      }, 0)[1];
      React.useEffect(
        function () {
          return ctx.locale.subscribe(function () {
            force();
          });
        },
        [ctx],
      );
    }

    function BarGlyph() {
      return h(
        'svg',
        { viewBox: '0 0 16 16', width: 15, height: 15, 'aria-hidden': true, fill: 'none' },
        h('rect', { x: 2.5, y: 9, width: 2.6, height: 5, rx: 0.8, fill: 'currentColor', opacity: 0.75 }),
        h('rect', { x: 6.7, y: 6, width: 2.6, height: 8, rx: 0.8, fill: 'currentColor', opacity: 0.9 }),
        h('rect', { x: 10.9, y: 2.5, width: 2.6, height: 11.5, rx: 0.8, fill: 'currentColor' }),
      );
    }

    function UsageBox(props) {
      const ctx = props.ctx;
      const wide = props.wide !== false;
      const usage = React.useSyncExternalStore(usageStore.subscribe, usageStore.getSnapshot);
      const open = React.useSyncExternalStore(uiStore.subscribe, uiStore.getOpen);
      useLocaleForce(ctx);

      const t = ctx.locale.bind(NS);
      const tooltip = interpolate(t('footer.tooltip'), {});
      const snapshot = usage.snapshot;
      const total = snapshot ? statsTotal(snapshot.total) : 0;
      const providers = snapshot ? snapshot.providers || [] : [];

      const segments = providers.slice(0, 4).map(function (provider) {
        return h('span', {
          key: provider.key,
          className: 'tuw-seg',
          style: { background: providerColor(provider.key), flexGrow: Math.max(1, statsTotal(provider.total)) },
        });
      });

      return h(
        'button',
        {
          className: 'tuw-box ' + (wide ? 'tuw-box-wide' : 'tuw-box-rail') + (open ? ' tuw-active' : ''),
          onClick: function () {
            uiStore.setOpen(!open);
          },
          title: wide ? tooltip : tooltip + ' · ' + humanize(total),
          'aria-label': tooltip,
          'aria-expanded': open,
        },
        h(BarGlyph, null),
        wide
          ? h(
              'span',
              { className: 'tuw-box-text' },
              h('span', { className: 'tuw-box-caption' }, interpolate(t('footer.caption'), {})),
              h('span', { className: 'tuw-box-value', title: total.toLocaleString() }, humanize(total)),
            )
          : null,
        wide && segments.length ? h('span', { className: 'tuw-box-segments', 'aria-hidden': true }, segments) : null,
      );
    }

    function ModelRow(props) {
      const ctx = props.ctx;
      const model = props.model;
      const t = ctx.locale.bind(NS);
      const detail = [];
      const parts = [
        ['panel.input', model.total.input],
        ['panel.output', model.total.output],
        ['panel.cacheRead', model.total.cacheRead],
        ['panel.cacheWrite', model.total.cacheWrite],
        ['panel.reasoning', model.total.reasoning],
      ];
      for (const part of parts) {
        if (part[1]) detail.push(interpolate(t(part[0]), {}) + ' ' + humanize(part[1]));
      }
      return h(
        'div',
        { className: 'tuw-model' },
        h(
          'div',
          { className: 'tuw-model-head' },
          h('span', { className: 'tuw-model-name', title: model.key }, model.key),
          h('span', { className: 'tuw-model-total', title: statsTotal(model.total).toLocaleString() }, humanize(statsTotal(model.total))),
        ),
        h('div', { className: 'tuw-model-detail' }, detail.join(' · ') + (detail.length ? ' · ' : '') + interpolate(t('panel.requests'), { n: model.total.requests || 0 })),
      );
    }

    function ProviderRow(props) {
      const ctx = props.ctx;
      const provider = props.provider;
      const expanded = props.expanded;
      const onToggle = props.onToggle;
      const t = ctx.locale.bind(NS);
      const total = statsTotal(provider.total);
      return h(
        React.Fragment,
        null,
        h(
          'button',
          { className: 'tuw-provider', onClick: onToggle, 'aria-expanded': expanded },
          h('span', { className: 'tuw-dot', style: { background: providerColor(provider.key) } }),
          h(
            'span',
            { className: 'tuw-provider-name' },
            providerName(provider.key),
            h('div', { className: 'tuw-provider-sub' }, interpolate(t('panel.requests'), { n: provider.total.requests || 0 }) + ' · ' + interpolate(t('panel.models'), { n: (provider.models || []).length })),
          ),
          h('span', { className: 'tuw-provider-total', title: total.toLocaleString() }, humanize(total)),
          h('span', { className: 'tuw-caret' + (expanded ? ' tuw-open' : '') }, '›'),
        ),
        expanded ? h('div', { className: 'tuw-models' }, (provider.models || []).map(function (model) {
          return h(ModelRow, { key: model.key, ctx: ctx, model: model });
        })) : null,
      );
    }

    function UsagePanel(props) {
      const ctx = props.ctx;
      const open = React.useSyncExternalStore(uiStore.subscribe, uiStore.getOpen);
      const usage = React.useSyncExternalStore(usageStore.subscribe, usageStore.getSnapshot);
      const expandedState = React.useState(null);
      const expanded = expandedState[0];
      const setExpanded = expandedState[1];
      useLocaleForce(ctx);

      React.useEffect(
        function () {
          if (!open) return undefined;
          const onKey = function (event) {
            if (event.key === 'Escape' && !uiStore.getModalOpen()) uiStore.setOpen(false);
          };
          document.addEventListener('keydown', onKey);
          return function () {
            document.removeEventListener('keydown', onKey);
          };
        },
        [open],
      );

      if (!open) return null;

      const t = ctx.locale.bind(NS);
      const snapshot = usage.snapshot;
      const providers = snapshot ? snapshot.providers || [] : [];
      const total = snapshot ? statsTotal(snapshot.total) : 0;

      let body;
      if (usage.error && !snapshot) {
        body = h('div', { className: 'tuw-error' }, interpolate(t('panel.error'), {}));
      } else if (!snapshot) {
        body = h('div', { className: 'tuw-empty' }, interpolate(t('panel.loading'), {}));
      } else if (providers.length === 0) {
        body = h('div', { className: 'tuw-empty' }, interpolate(t('panel.empty'), {}));
      } else {
        body = h(
          'div',
          { className: 'tuw-providers', role: 'list' },
          providers.map(function (provider) {
            return h(ProviderRow, {
              key: provider.key,
              ctx: ctx,
              provider: provider,
              expanded: expanded === provider.key,
              onToggle: function () {
                setExpanded(expanded === provider.key ? null : provider.key);
              },
            });
          }),
        );
      }

      return h(
        'div',
        { className: 'tuw-layer' },
        h('div', { className: 'tuw-backdrop', onClick: function () { uiStore.setOpen(false); } }),
        h(
          'section',
          { className: 'tuw-panel', role: 'dialog', 'aria-label': interpolate(t('panel.title'), {}) },
          h(
            'header',
            { className: 'tuw-head' },
            h(
              'div',
              { className: 'tuw-head-text' },
              h('div', { className: 'tuw-title' }, interpolate(t('panel.title'), {})),
              h('div', { className: 'tuw-sub' }, snapshot ? snapshot.today : ''),
            ),
            h('span', { className: 'tuw-total', title: total.toLocaleString() }, humanize(total)),
            h(
              'button',
              {
                className: 'tuw-close',
                onClick: function () {
                  uiStore.setOpen(false);
                },
                'aria-label': interpolate(t('panel.close'), {}),
              },
              '×',
            ),
          ),
          body,
          h(
            'footer',
            { className: 'tuw-foot' },
            h('span', null, usage.updatedAt ? interpolate(t('panel.updated'), { t: new Date(usage.updatedAt).toLocaleTimeString() }) : ''),
            h(
              'button',
              {
                className: 'tuw-stats-btn',
                onClick: function () {
                  uiStore.setModalOpen(true);
                },
              },
              interpolate(t('stats.button'), {}),
            ),
          ),
        ),
      );
    }

    // ---------------------------------------------------------------- statistics dialog

    const RANGES = ['today', '24h', '7d', '14d', '30d', 'all'];
    const RANGE_DAY_COUNTS = { '7d': 7, '14d': 14, '30d': 30 };

    function emptyStats() {
      return { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, reasoning: 0, requests: 0 };
    }

    function addStats(target, stats) {
      target.input += stats.input || 0;
      target.output += stats.output || 0;
      target.cacheRead += stats.cacheRead || 0;
      target.cacheWrite += stats.cacheWrite || 0;
      target.reasoning += stats.reasoning || 0;
      target.requests += stats.requests || 0;
    }

    /** Build the chart buckets for one range; each: { key, label, title, stats }. */
    function buildBuckets(range, snapshot) {
      const buckets = [];
      if (!snapshot) return buckets;
      const now = new Date();
      if (range === 'today') {
        const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        for (let hour = 0; hour <= now.getHours(); hour++) {
          const date = new Date(start.getTime() + hour * 3600000);
          const key = hourKeyOf(date);
          buckets.push({
            key: key,
            label: pad2(hour) + ':00',
            title: dayKeyOf(date).replace(/-/g, '/') + ' ' + pad2(hour) + ':00',
            stats: (snapshot.hours && snapshot.hours[key]) || null,
          });
        }
      } else if (range === '24h') {
        for (let i = 23; i >= 0; i--) {
          const date = new Date(now.getTime() - i * 3600000);
          const key = hourKeyOf(date);
          buckets.push({
            key: key,
            label: pad2(date.getHours()) + ':00',
            title: dayKeyOf(date).replace(/-/g, '/') + ' ' + pad2(date.getHours()) + ':00',
            stats: (snapshot.hours && snapshot.hours[key]) || null,
          });
        }
      } else if (range === 'all') {
        const keys = Object.keys(snapshot.days || {}).sort();
        for (const key of keys) {
          buckets.push({
            key: key,
            label: key.slice(5).replace('-', '/'),
            title: key.replace(/-/g, '/'),
            stats: snapshot.days[key] || null,
          });
        }
      } else {
        const count = RANGE_DAY_COUNTS[range] || 7;
        for (let i = count - 1; i >= 0; i--) {
          const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
          const key = dayKeyOf(date);
          buckets.push({
            key: key,
            label: key.slice(5).replace('-', '/'),
            title: key.replace(/-/g, '/'),
            stats: (snapshot.days && snapshot.days[key]) || null,
          });
        }
      }
      return buckets;
    }

    /** 铺满整个保留期：从 400 天前所在周的周一到本周，无记录日为白框。 */
    const HEATMAP_DAYS = 400;

    function buildHeatmap(snapshot) {
      const map = (snapshot && snapshot.days) || {};
      const last = new Date();
      const earliest = new Date(last.getFullYear(), last.getMonth(), last.getDate() - (HEATMAP_DAYS - 1));
      const start = new Date(earliest.getFullYear(), earliest.getMonth(), earliest.getDate() - ((earliest.getDay() + 6) % 7));
      const weeks = [];
      let maxValue = 0;
      let cursor = start;
      while (cursor <= last) {
        const week = [];
        for (let dow = 0; dow < 7; dow++) {
          const date = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + dow);
          const key = dayKeyOf(date);
          const stats = date <= last ? map[key] || null : null;
          const value = stats ? statsTotal(stats) : 0;
          if (value > maxValue) maxValue = value;
          week.push({ key: key, stats: stats, future: date > last });
        }
        weeks.push(week);
        cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + 7);
      }
      if (maxValue <= 0) maxValue = 1;
      // Month labels: mark the column holding the 1st of each month; resolve
      // collisions by shifting right. The final month anchors to the grid's
      // right edge so it is never clipped nor overlapping its predecessor.
      const candidates = [];
      let runningMonth = -1;
      weeks.forEach(function (week, index) {
        for (const cell of week) {
          if (cell.future) continue;
          const date = new Date(cell.key + 'T12:00:00');
          const token = date.getFullYear() * 12 + date.getMonth();
          if (token > runningMonth) {
            runningMonth = token;
            if (date.getDate() === 1) candidates.push({ index: index, text: date.getMonth() + 1 + '月' });
          }
        }
      });
      const monthLabels = [];
      let lastIndex = -10;
      candidates.forEach(function (c, i) {
        const isLast = i === candidates.length - 1;
        const index = Math.min(Math.max(c.index, lastIndex + 3), weeks.length - 1);
        monthLabels.push({ index: index, text: c.text, end: isLast });
        lastIndex = index;
      });
      // Range text: first cell through the last non-future cell.
      const firstKey = weeks[0][0].key;
      let lastKey = firstKey;
      for (const week of weeks) {
        for (const cell of week) {
          if (!cell.future && cell.stats) lastKey = cell.key;
        }
      }
      return {
        weeks: weeks,
        maxValue: maxValue,
        monthLabels: monthLabels,
        dow: ['周一', '周三', '周五', '周日'],
        weekCount: weeks.length,
        firstKey: firstKey,
        lastKey: lastKey,
      };
    }

    function UsageStatsModal(props) {
      const ctx = props.ctx;
      const open = React.useSyncExternalStore(uiStore.subscribe, uiStore.getModalOpen);
      const usage = React.useSyncExternalStore(usageStore.subscribe, usageStore.getSnapshot);
      const rangeState = React.useState('today');
      const range = rangeState[0];
      const setRange = rangeState[1];
      const tipState = React.useState(null);
      const tip = tipState[0];
      const setTip = tipState[1];
      useLocaleForce(ctx);

      React.useEffect(
        function () {
          if (!open) return undefined;
          const onKey = function (event) {
            if (event.key === 'Escape') uiStore.setModalOpen(false);
          };
          document.addEventListener('keydown', onKey);
          return function () {
            document.removeEventListener('keydown', onKey);
            setTip(null);
          };
        },
        [open],
      );

      if (!open) return null;

      const t = ctx.locale.bind(NS);
      const snapshot = usage.snapshot;
      const buckets = buildBuckets(range, snapshot);
      const totals = emptyStats();
      let maxValue = 0;
      for (const bucket of buckets) {
        if (bucket.stats) {
          addStats(totals, bucket.stats);
          const value = statsTotal(bucket.stats);
          if (value > maxValue) maxValue = value;
        }
      }
      if (maxValue <= 0) maxValue = 1;

      const labelStep = Math.max(1, Math.ceil(buckets.length / 10));
      const bars = buckets.map(function (bucket, index) {
        const value = bucket.stats ? statsTotal(bucket.stats) : 0;
        const height = Math.max(value > 0 ? 3 : 1.5, Math.round((value / maxValue) * 10000) / 100);
        const showTip = function (event) {
          setTip({
            x: event.clientX,
            y: event.clientY,
            title: bucket.title,
            tokens: value,
            requests: bucket.stats ? bucket.stats.requests || 0 : 0,
          });
        };
        return h('div', {
          key: bucket.key,
          className: 'tuw-bar' + (value > 0 ? '' : ' tuw-zero'),
          style: { height: height + '%' },
          onMouseEnter: showTip,
          onMouseMove: showTip,
          onMouseLeave: function () {
            setTip(null);
          },
        });
      });

      const xLabels = [];
      buckets.forEach(function (bucket, index) {
        if (index % labelStep !== 0 && index !== buckets.length - 1) return;
        xLabels.push(
          h(
            'span',
            {
              key: bucket.key,
              className: 'tuw-xlabel',
              style: { left: ((index + 0.5) / buckets.length) * 100 + '%' },
            },
            bucket.label,
          ),
        );
      });

      const totalTokens = statsTotal(totals);
      const promptTokens = totals.input + totals.cacheRead + totals.cacheWrite;
      const hitRate = promptTokens > 0 ? ((totals.cacheRead / promptTokens) * 100).toFixed(1) + '%' : '--';
      const isHourly = range === 'today' || range === '24h';
      const isHeatmap = range === 'all';
      const heat = isHeatmap ? buildHeatmap(snapshot) : null;
      const chartTitle = isHeatmap ? interpolate(t('stats.heatmapTitle'), {}) : 'Tokens · ' + (isHourly ? '按小时' : '按天');

      let chartBody;
      if (!snapshot || buckets.length === 0) {
        chartBody = h('div', { className: 'tuw-empty' }, interpolate(t('stats.noData'), {}));
      } else if (heat) {
        const cellTip = function (cell) {
          return function (event) {
            setTip({
              x: event.clientX,
              y: event.clientY,
              title: cell.key.replace(/-/g, '/'),
              tokens: cell.stats ? statsTotal(cell.stats) : 0,
              requests: cell.stats ? cell.stats.requests || 0 : 0,
            });
          };
        };
        chartBody = h(
          'div',
          { className: 'tuw-heat' },
          h(
            'div',
            { className: 'tuw-heat-body' },
            h(
              'div',
              { className: 'tuw-heat-range' },
              formatRangeText(heat.firstKey, heat.lastKey) + '  ·  ' + formatYi(totalTokens) + ' Token · ' + totals.requests.toLocaleString() + ' 次请求',
            ),
            h(
              'div',
              { className: 'tuw-heat-months' },
              heat.monthLabels.map(function (m) {
                return h('span', { key: m.index + m.text, className: 'tuw-heat-month' + (m.end ? ' tuw-end' : ''), style: m.end ? { right: '0px' } : { left: (m.index / heat.weekCount) * 100 + '%' } }, m.text);
              }),
            ),
            h(
              'div',
              { className: 'tuw-heat-weeks' },
              heat.weeks.map(function (week) {
                return h(
                  'div',
                  { key: week[0].key, className: 'tuw-heat-col' },
                  week.map(function (cell) {
                    if (cell.future) return h('div', { key: cell.key, className: 'tuw-cell' });
                    const value = cell.stats ? statsTotal(cell.stats) : 0;
                    const ratio = value / heat.maxValue;
                    const level = value <= 0 ? 0 : ratio < 0.25 ? 1 : ratio < 0.5 ? 2 : ratio < 0.75 ? 3 : 4;
                    return h('div', {
                      key: cell.key,
                      className: 'tuw-cell' + (level ? ' tuw-l' + level : ''),
                      onMouseEnter: cellTip(cell),
                      onMouseMove: cellTip(cell),
                      onMouseLeave: function () {
                        setTip(null);
                      },
                    });
                  }),
                );
              }),
              heat.dow.map(function (d, i) {
                return h('span', { key: d, className: 'tuw-heat-dowlabel', style: { top: ((i * 2 + 0.5) / 7) * 100 + '%' } }, d);
              }),
            ),
            h(
              'div',
              { className: 'tuw-heat-legend' },
              h('span', null, interpolate(t('stats.less'), {})),
              h('span', { className: 'tuw-cell' }),
              h('span', { className: 'tuw-cell tuw-l1' }),
              h('span', { className: 'tuw-cell tuw-l2' }),
              h('span', { className: 'tuw-cell tuw-l3' }),
              h('span', { className: 'tuw-cell tuw-l4' }),
              h('span', null, interpolate(t('stats.more'), {})),
            ),
          ),
        );
      } else {
        chartBody = h(
          'div',
          { className: 'tuw-chart' },
          h('div', { className: 'tuw-yaxis' }, h('span', null, formatWan(maxValue)), h('span', null, formatWan(maxValue / 2)), h('span', null, '0')),
          h(
            'div',
            { className: 'tuw-plot' },
            h('div', { className: 'tuw-grid', style: { top: '0%' } }),
            h('div', { className: 'tuw-grid', style: { top: '50%' } }),
            h('div', { className: 'tuw-grid', style: { top: '100%' } }),
            h('div', { className: 'tuw-bars' }, bars),
            h('div', { className: 'tuw-xaxis' }, xLabels),
          ),
        );
      }

      return h(
        'div',
        { className: 'tuw-layer-modal' },
        h('div', { className: 'tuw-modal-backdrop', onClick: function () { uiStore.setModalOpen(false); } }),
        h(
          'section',
          { className: 'tuw-modal', role: 'dialog', 'aria-label': interpolate(t('stats.title'), {}) },
          h(
            'header',
            { className: 'tuw-modal-head' },
            h('div', { className: 'tuw-modal-title' }, interpolate(t('stats.title'), {})),
            h(
              'button',
              {
                className: 'tuw-close',
                onClick: function () {
                  uiStore.setModalOpen(false);
                },
                'aria-label': interpolate(t('panel.close'), {}),
              },
              '×',
            ),
          ),
          h(
            'div',
            { className: 'tuw-ranges' },
            RANGES.map(function (key) {
              return h(
                'button',
                {
                  key: key,
                  className: 'tuw-range' + (range === key ? ' tuw-on' : ''),
                  onClick: function () {
                    setRange(key);
                    setTip(null);
                  },
                },
                interpolate(t('stats.range.' + key), {}),
              );
            }),
          ),
          h(
            'div',
            { className: 'tuw-summary' },
            h(
              'div',
              { className: 'tuw-sum' },
              h('div', { className: 'tuw-sum-label' }, interpolate(t('stats.totalRequests'), {})),
              h('div', { className: 'tuw-sum-value' }, totals.requests.toLocaleString()),
            ),
            h(
              'div',
              { className: 'tuw-sum' },
              h('div', { className: 'tuw-sum-label' }, interpolate(t('stats.totalTokens'), {})),
              h('div', { className: 'tuw-sum-value', title: totalTokens.toLocaleString() }, formatWan(totalTokens)),
              h('div', { className: 'tuw-sum-sub' }, interpolate(t('stats.inOut'), { i: formatWan(totals.input), o: formatWan(totals.output), c: formatWan(totals.cacheRead) })),
            ),
            h(
              'div',
              { className: 'tuw-sum' },
              h('div', { className: 'tuw-sum-label' }, interpolate(t('stats.hitRate'), {})),
              h('div', { className: 'tuw-sum-value' }, hitRate),
            ),
          ),
          h(
            'div',
            { className: 'tuw-chartbox' },
            h('div', { className: 'tuw-chart-title' }, chartTitle),
            heat ? h('div', { className: 'tuw-heat-caption' }, interpolate(t('stats.heatmapCaption'), { n: heat.weekCount })) : null,
            chartBody,
          ),
        ),
        tip
          ? h(
              'div',
              { className: 'tuw-tip', style: { left: tip.x + 14 + 'px', top: tip.y + 14 + 'px' } },
              h('div', { className: 'tuw-tip-title' }, tip.title),
              h('div', null, interpolate(t('stats.tokens'), {}) + ' ' + tip.tokens.toLocaleString()),
              h('div', null, interpolate(t('panel.requests'), { n: tip.requests })),
            )
          : null,
      );
    }

    // ---------------------------------------------------------------- plugin entry

    return {
      inject: ['slots', 'locale', 'timer'],
      apply(ctx) {
        for (const locale of Object.keys(DICTS)) {
          const dict = DICTS[locale];
          ctx.effect(
            function () {
              return ctx.locale.register(NS, locale, dict);
            },
            'token-usage-widget: locale ' + locale,
          );
        }
        usageStore.setTimer(ctx.timer);

        ctx.slots.inject('sidebar.footer.action', function () {
          return ctx.slots.register({ name: 'sidebar.footer.action', id: 'token-usage', order: 20, label: function () { return interpolate(ctx.locale.bind(NS)('footer.tooltip'), {}); } }, function (props) {
            return h(UsageBox, Object.assign({}, props, { ctx: ctx }));
          });
        });

        ctx.slots.inject('shell.overlay', function () {
          return ctx.slots.register({ name: 'shell.overlay', id: 'token-usage-panel', order: 20 }, function () {
            return h(UsagePanel, { ctx: ctx });
          });
        });

        ctx.slots.inject('shell.overlay', function () {
          return ctx.slots.register({ name: 'shell.overlay', id: 'token-usage-stats', order: 21 }, function () {
            return h(UsageStatsModal, { ctx: ctx });
          });
        });
      },
    };
  },
});
