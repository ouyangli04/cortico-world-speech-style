/**
 * 「说话方式」的设置项。
 *
 * 风格本身不在代码里，而是风格文件夹里的一份份 .md；
 * 设置页的下拉直接列出这些文件名，所以「选说话方式」= 选文件。
 *
 * 公版不往系统提示里注入任何东西：选中的那份只有助手调 style_show
 * 的时候才会读到，因此切换不需要重建提示前缀。
 */
import type { ConfigGroup } from 'cortico/core/config-schema.ts';

/** 下拉里的「不启用」。存进 config.json 的也是这个字面值。 */
export const OFF_LABEL = '（不启用）';

export interface SpeechStyleConfig {
  /** World 开关；由 bot 声明或部署配置决定，World 自己不读它。 */
  enabled: boolean;
  /** 选中的风格名（= 文件名去 .md）；OFF_LABEL / off / none = 不用。 */
  style: string;
  /** 口头禅；空 = 没有。有占位符就替换/删行；没占位符且文件没口癖节就在末尾补一行；文件有口癖节则听文件的。 */
  catchphrase: string;
  /** 风格文件夹；空 = 用插件包里的 styles/。 */
  stylesDir: string;
  /** 返回正文的字数上限，防止一份超长风格把上下文挤爆。 */
  maxChars: number;
}

export const DEFAULTS: SpeechStyleConfig = {
  enabled: false,
  style: OFF_LABEL,
  catchphrase: '',
  stylesDir: '',
  maxChars: 3000,
};

/** 空、off、none 和设置页的「不启用」都算关掉。 */
export function isOff(style: unknown): boolean {
  if (typeof style !== 'string') return true;
  const value = style.trim();
  if (value === '' || value === OFF_LABEL) return true;
  const lower = value.toLowerCase();
  return lower === 'off' || lower === 'none';
}

/** 设置页下拉：选项由 World 的 `configOptions('speech-style.pick')` 现探；值仍是文件名。 */
export function styleConfigGroup(current = ''): ConfigGroup {
  return {
    id: 'world:speech-style.pick',
    owner: 'world:speech-style',
    schema: {
      type: 'object',
      title: '说话方式',
      description: '一种说话方式就是风格文件夹里的一份 .md。这个 World 不往系统提示里写东西：助手需要时自己用工具读当前选中的那一份，读不到就按自己的性子说。',
      properties: {
        'worlds.speech-style.style': {
          type: 'string',
          title: '当前用哪一种',
          'x-options': 'speech-style.pick',
          'x-hot': true,
          description: '下拉里分「预设 / 自定」两组；存的仍是文件名（不含 .md），同名时自定覆盖预设。以 _ 开头的文件不会出现。新加或改名文件后，重开这个页面才会刷新下拉。切换不需要重启；真正读到正文要调 style_show。',
        },
        'worlds.speech-style.catchphrase': {
          type: 'string',
          title: '口头禅',
          'x-hot': true,
          description: '可以留空。正文有 {{catchphrase}}：填了替换，留空把带占位符的那一整行去掉；正文没有占位符、也没有「口癖/口头禅」一节（或那一节是空的）：填了就在正文末尾补一行「口头禅：…」，留空不补；文件自己在「口癖/口头禅」一节写了内容：以文件为准，设置里的值不追加。只处理正文，不改标题和一句话说明。',
        },
        'worlds.speech-style.stylesDir': {
          type: 'string',
          title: '风格文件夹',
          'x-path': { kind: 'directory' },
          'x-hot': true,
          description: '留空 = 只用插件包里的 styles/。填一个目录 = 在包内预设之外再读这里（两处合并；同名时自定覆盖预设；不存在的目录只警告，不会自动建），适合放自己写的风格。以 _ 开头的文件会被跳过；新目录里的文件要重开这个页面才会出现在下拉里。',
        },
        'worlds.speech-style.maxChars': {
          type: 'integer',
          title: '返回上限（字）',
          minimum: 200,
          maximum: 12000,
          'x-hot': true,
          description: '助手读一份风格时最多给多少字。一份风格写 60–120 行就够，写太长既挤上下文又费钱；超了会被截断并注明。改完不需要重启。',
        },
      },
    },
  };
}
