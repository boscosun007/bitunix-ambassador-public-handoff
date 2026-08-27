"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { accountTypes, contactMethods, type AccountType, type ApplicationSubmission } from "../lib/ambassador-applications";
import { publicAssetUrl, submitPublicApplication } from "../lib/public-runtime";
import { LanguageSwitcher, localeText, type SiteLanguage, useSiteLanguage } from "../lib/site-language";
import { toTraditionalChinese } from "../lib/traditional-chinese";
import worldTopologySource from "world-atlas/countries-110m.json";

type Application = ApplicationSubmission;
type RegionName = "拉丁美洲" | "菲律宾" | "泰国" | "印度";

const initialApplication: Application = {
  fullName: "",
  uid: "",
  email: "",
  market: "菲律宾",
  latamCountry: "",
  city: "",
  language: "English / Filipino",
  contactMethod: "",
  contact: "",
  accountType: "我是普通用户",
  communitySize: "1–100人",
  monthlyInvites: "1–10人",
  introduction: "",
  methods: ["线上社群", "一对一邀请"],
  channels: ["Telegram"],
  referralPreference: "我已了解并可接受",
  referralAcknowledged: false,
  privacyConsent: false,
  ruleConsent: false,
};

const marketLanguages: Record<RegionName, string> = {
  "拉丁美洲": "Español / Português",
  "菲律宾": "English / Filipino",
  "泰国": "ไทย / English",
  "印度": "English / हिन्दी",
};

function initialApplicationForMarket(market: RegionName): Application {
  return {
    ...initialApplication,
    market,
    language: marketLanguages[market],
    latamCountry: "",
    methods: [...initialApplication.methods],
    channels: [...initialApplication.channels],
  };
}

const latamCountries = ["Argentina", "Brazil", "Chile", "Colombia", "Ecuador", "Mexico", "Paraguay", "Peru", "Uruguay"] as const;

const supportRegionLanguages: Record<RegionName, string> = {
  "拉丁美洲": "西班牙语 / 葡萄牙语",
  "菲律宾": "英语 / 菲律宾语",
  "泰国": "泰语 / 英语",
  "印度": "英语 / 印地语",
};

const regions: ReadonlyArray<{ code: string; name: RegionName; nameEn: string; nameEs: string; namePt: string; note: string; accent: string }> = [
  { code: "LATAM", name: "拉丁美洲", nameEn: "Latin America", nameEs: "Latinoamérica", namePt: "América Latina", note: "Español · Português", accent: "01" },
  { code: "PH", name: "菲律宾", nameEn: "Philippines", nameEs: "Filipinas", namePt: "Filipinas", note: "English · Filipino", accent: "02" },
  { code: "TH", name: "泰国", nameEn: "Thailand", nameEs: "Tailandia", namePt: "Tailândia", note: "ไทย · English", accent: "03" },
  { code: "IN", name: "印度", nameEn: "India", nameEs: "India", namePt: "Índia", note: "English · हिन्दी", accent: "04" },
];

const telegramCommunities: Record<RegionName, { url: string; qrImage: string }> = {
  "拉丁美洲": { url: "https://t.me/+R-xUrC9Pi5pkODY1", qrImage: "/assets/community/telegram-latam.svg" },
  "菲律宾": { url: "https://t.me/+mTSUdOH-M9QxNTdl", qrImage: "/assets/community/telegram-philippines.svg" },
  "泰国": { url: "https://t.me/+wkrkXOrZgzQ2YWVl", qrImage: "/assets/community/telegram-thailand.svg" },
  "印度": { url: "https://t.me/+hJthuhINHJdiOWU1", qrImage: "/assets/community/telegram-india.svg" },
};

const heroMarkets: Record<RegionName, {
  code: string;
  status: string;
  statusEn: string;
  statusEs: string;
  statusPt: string;
  center: [number, number];
  zoom: number;
  countries: { id: string; name: string; nameEn: string; nameEs: string; namePt: string; lon: number; lat: number }[];
}> = {
  "拉丁美洲": {
    code: "LATAM",
    status: "9个开放国家",
    statusEn: "9 markets open",
    statusEs: "9 mercados abiertos",
    statusPt: "9 mercados abertos",
    center: [-65, -17],
    zoom: 1.08,
    countries: [
      { id: "484", name: "墨西哥", nameEn: "Mexico", nameEs: "México", namePt: "México", lon: -102, lat: 23 },
      { id: "170", name: "哥伦比亚", nameEn: "Colombia", nameEs: "Colombia", namePt: "Colômbia", lon: -74, lat: 4 },
      { id: "218", name: "厄瓜多尔", nameEn: "Ecuador", nameEs: "Ecuador", namePt: "Equador", lon: -78.5, lat: -1.5 },
      { id: "604", name: "秘鲁", nameEn: "Peru", nameEs: "Perú", namePt: "Peru", lon: -75, lat: -10 },
      { id: "076", name: "巴西", nameEn: "Brazil", nameEs: "Brasil", namePt: "Brasil", lon: -52, lat: -10 },
      { id: "600", name: "巴拉圭", nameEn: "Paraguay", nameEs: "Paraguay", namePt: "Paraguai", lon: -58, lat: -23 },
      { id: "152", name: "智利", nameEn: "Chile", nameEs: "Chile", namePt: "Chile", lon: -71, lat: -34 },
      { id: "032", name: "阿根廷", nameEn: "Argentina", nameEs: "Argentina", namePt: "Argentina", lon: -64, lat: -38 },
      { id: "858", name: "乌拉圭", nameEn: "Uruguay", nameEs: "Uruguay", namePt: "Uruguai", lon: -56, lat: -33 },
    ],
  },
  "菲律宾": {
    code: "PH",
    status: "菲律宾开放",
    statusEn: "Philippines market open",
    statusEs: "Mercado de Filipinas abierto",
    statusPt: "Mercado das Filipinas aberto",
    center: [122.5, 12.5],
    zoom: 2.12,
    countries: [{ id: "608", name: "菲律宾", nameEn: "Philippines", nameEs: "Filipinas", namePt: "Filipinas", lon: 122.5, lat: 12.5 }],
  },
  "泰国": {
    code: "TH",
    status: "泰国开放",
    statusEn: "Thailand market open",
    statusEs: "Mercado de Tailandia abierto",
    statusPt: "Mercado da Tailândia aberto",
    center: [101, 15],
    zoom: 1.94,
    countries: [{ id: "764", name: "泰国", nameEn: "Thailand", nameEs: "Tailandia", namePt: "Tailândia", lon: 101, lat: 15 }],
  },
  "印度": {
    code: "IN",
    status: "印度开放",
    statusEn: "India market open",
    statusEs: "Mercado de India abierto",
    statusPt: "Mercado da Índia aberto",
    center: [79, 22],
    zoom: 1.46,
    countries: [{ id: "356", name: "印度", nameEn: "India", nameEs: "India", namePt: "Índia", lon: 79, lat: 22 }],
  },
};

type HeroMarket = (typeof heroMarkets)[RegionName];

type GeoPoint = [number, number];
type CountryGeometry = { id: string; name: string; polygons: GeoPoint[][][] };
type TopologyGeometry = {
  type: "Polygon" | "MultiPolygon";
  id?: string | number;
  properties?: { name?: string };
  arcs: number[][] | number[][][];
};
type WorldTopology = {
  transform: { scale: [number, number]; translate: [number, number] };
  arcs: GeoPoint[][];
  objects: { countries: { geometries: TopologyGeometry[] } };
};

const bundledWorldTopology = worldTopologySource as unknown as WorldTopology;

let worldGeometryPromise: Promise<CountryGeometry[]> | null = null;

function loadWorldGeometry() {
  if (worldGeometryPromise) return worldGeometryPromise;
  worldGeometryPromise = Promise.resolve().then(() => {
    const topology = bundledWorldTopology;
    const { scale, translate } = topology.transform;
    const arcCache = new Map<number, GeoPoint[]>();
    const decodeArc = (arcIndex: number) => {
      const sourceIndex = arcIndex < 0 ? ~arcIndex : arcIndex;
      if (!arcCache.has(sourceIndex)) {
        let x = 0;
        let y = 0;
        arcCache.set(sourceIndex, topology.arcs[sourceIndex].map(([dx, dy]) => {
          x += dx;
          y += dy;
          return [x * scale[0] + translate[0], y * scale[1] + translate[1]] as GeoPoint;
        }));
      }
      const decoded = arcCache.get(sourceIndex)!;
      return arcIndex < 0 ? [...decoded].reverse() : decoded;
    };
    const stitchRing = (indices: number[]) => indices.flatMap((arcIndex, index) => {
      const arc = decodeArc(arcIndex);
      return index === 0 ? arc : arc.slice(1);
    });

    return topology.objects.countries.geometries.map((geometry) => {
      const polygonArcs = geometry.type === "Polygon"
        ? [geometry.arcs as number[][]]
        : geometry.arcs as number[][][];
      return {
        id: String(geometry.id ?? "").padStart(3, "0"),
        name: geometry.properties?.name ?? "",
        polygons: polygonArcs.map((polygon) => polygon.map(stitchRing)),
      };
    });
  });
  worldGeometryPromise.catch(() => {
    worldGeometryPromise = null;
  });
  return worldGeometryPromise;
}

const ambassadorPillars = [
  {
    code: "LOCAL TRUST",
    codeZh: "本地信任",
    codeEs: "CONFIANZA LOCAL",
    codePt: "CONFIANÇA LOCAL",
    title: "用你的语言 建立真实信任",
    text: "用当地用户熟悉的表达，把复杂产品讲清楚，让第一次认识Bitunix更自然、更可信。",
    titleEn: "Build trust in your own voice",
    textEn: "Explain complex products in a language your local audience understands, making their first Bitunix experience clearer and more credible.",
    titleEs: "Genera confianza con tu propia voz",
    textEs: "Explica productos complejos en un lenguaje cercano para tu audiencia local y haz que su primera experiencia con Bitunix sea más clara y confiable.",
    titlePt: "Construa confiança com a sua própria voz",
    textPt: "Explique produtos complexos na linguagem do seu público local e torne a primeira experiência com a Bitunix mais clara e confiável.",
    icon: "◎",
  },
  {
    code: "COMMUNITY GROWTH",
    codeZh: "社群成长",
    codeEs: "CRECIMIENTO DE LA COMUNIDAD",
    codePt: "CRESCIMENTO DA COMUNIDADE",
    title: "把真实连接 变成持续影响力",
    text: "从一次分享开始，连接志同道合的交易者。通过内容、交流与官方支持，让社群持续活跃并不断成长。",
    titleEn: "Turn real connections into lasting influence",
    textEn: "Start with one genuine recommendation, connect with like-minded traders, and keep your community active with content and official support.",
    titleEs: "Convierte conexiones reales en influencia duradera",
    textEs: "Empieza con una recomendación auténtica, conecta con traders afines y mantén activa tu comunidad con contenido y apoyo oficial.",
    titlePt: "Transforme conexões reais em influência duradoura",
    textPt: "Comece com uma recomendação autêntica, conecte-se com traders com interesses semelhantes e mantenha sua comunidade ativa com conteúdo e suporte oficial.",
    icon: "⌁",
  },
  {
    code: "CLEAR REWARD",
    codeZh: "清晰奖励",
    codeEs: "RECOMPENSA CLARA",
    codePt: "RECOMPENSA CLARA",
    title: "每一次有效推荐 都有清晰回报",
    text: "成功邀请符合活动条件的真实新用户，即可获得10 USDT一次性大使奖励，规则透明，结果可核验。",
    titleEn: "Clear rewards for every qualified referral",
    textEn: "Earn a one-time 10 USDT ambassador reward for each genuine new user who meets the program requirements.",
    titleEs: "Recompensas claras por cada referido cualificado",
    textEs: "Recibe una recompensa única de 10 USDT por cada nuevo usuario real que cumpla los requisitos del programa.",
    titlePt: "Recompensas claras por cada indicação qualificada",
    textPt: "Receba uma recompensa única de 10 USDT por cada novo usuário real que cumprir os requisitos do programa.",
    icon: "✦",
  },
];

const rewardSteps = [
  { id: "01", title: "完成首次注册", titleEn: "Complete first registration", titleEs: "Completar el primer registro", titlePt: "Concluir o primeiro cadastro", text: "好友通过你的专属链接或邀请码首次注册Bitunix。", textEn: "A friend registers with Bitunix for the first time through your referral link or code.", textEs: "Un amigo se registra por primera vez en Bitunix mediante tu enlace o código de referido.", textPt: "Um amigo se cadastra pela primeira vez na Bitunix usando seu link ou código de indicação.", value: "注册", valueEn: "REGISTER", valueEs: "REGISTRO", valuePt: "CADASTRO" },
  { id: "02", title: "达到入金门槛", titleEn: "Meet the deposit threshold", titleEs: "Alcanzar el depósito mínimo", titlePt: "Atingir o depósito mínimo", text: "累计合格外部净入金达到100 USDT。", textEn: "The user reaches 100 USDT in qualified external net deposits.", textEs: "El usuario alcanza 100 USDT en depósitos externos netos cualificados.", textPt: "O usuário atinge 100 USDT em depósitos externos líquidos qualificados.", value: "≥100 USDT", valueEn: "≥100 USDT", valueEs: "≥100 USDT", valuePt: "≥100 USDT" },
  { id: "03", title: "完成有效交易", titleEn: "Complete a qualified trade", titleEs: "Completar una operación válida", titlePt: "Concluir uma negociação válida", text: "完成至少1笔符合活动规则的有效交易。", textEn: "The user completes at least one trade that meets the program rules.", textEs: "El usuario completa al menos una operación que cumple las reglas del programa.", textPt: "O usuário conclui pelo menos uma negociação que atende às regras do programa.", value: "≥1 笔交易", valueEn: "≥1 TRADE", valueEs: "≥1 OPERACIÓN", valuePt: "≥1 NEGOCIAÇÃO" },
  { id: "04", title: "通过资格审核", titleEn: "Pass the eligibility review", titleEs: "Superar la revisión de elegibilidad", titlePt: "Passar pela análise de elegibilidade", text: "完成条件后进入T+7观察，通过审核即可计奖。", textEn: "After a T+7 observation period, an approved referral becomes reward-eligible.", textEs: "Tras un período de observación T+7, el referido aprobado podrá generar recompensa.", textPt: "Após um período de observação T+7, a indicação aprovada poderá gerar recompensa.", value: "T+7", valueEn: "T+7", valueEs: "T+7", valuePt: "T+7" },
];

const joinSteps = [
  { id: "01", title: "提交申请", titleEn: "Submit your application", titleEs: "Envía tu solicitud", titlePt: "Envie sua candidatura", text: "填写UID、所在地区、联系方式和你的推广情况。", textEn: "Share your UID, region, contact details, and how you plan to grow your community.", textEs: "Indica tu UID, región, datos de contacto y cómo planeas hacer crecer tu comunidad.", textPt: "Informe seu UID, região, dados de contato e como pretende desenvolver sua comunidade." },
  { id: "02", title: "等待资格审核", titleEn: "Complete eligibility review", titleEs: "Completa la revisión de elegibilidad", titlePt: "Conclua a análise de elegibilidade", text: "Bitunix将根据账号状态、地区及活动资格进行确认。", textEn: "Bitunix reviews your account status, region, and program eligibility.", textEs: "Bitunix revisará el estado de tu cuenta, tu región y tu elegibilidad para el programa.", textPt: "A Bitunix analisará o status da sua conta, sua região e sua elegibilidade para o programa." },
  { id: "03", title: "进入大使页面", titleEn: "Open your ambassador workspace", titleEs: "Accede a tu espacio de embajador", titlePt: "Acesse seu espaço de embaixador", text: "审核通过后查看计划详情，并获取专属邀请工具、活动教程与官方社群入口。", textEn: "Once approved, access your referral tools, practical guides, and official community support.", textEs: "Tras la aprobación, accede a tus herramientas de referidos, guías prácticas y soporte de la comunidad oficial.", textPt: "Após a aprovação, acesse suas ferramentas de indicação, guias práticos e suporte da comunidade oficial." },
  { id: "04", title: "开始邀请", titleEn: "Start inviting", titleEs: "Empieza a invitar", titlePt: "Comece a convidar", text: "分享你的链接，邀请真实新用户，解锁大使奖励。", textEn: "Share your link, bring in genuine new users, and unlock ambassador rewards.", textEs: "Comparte tu enlace, atrae nuevos usuarios reales y desbloquea recompensas de embajador.", textPt: "Compartilhe seu link, atraia novos usuários reais e desbloqueie recompensas de embaixador." },
];

const participantTypes = [
  {
    code: "普通用户",
    codeEn: "INDIVIDUAL USER",
    title: "把真实分享变成增长行动",
    titleEn: "Turn genuine sharing into growth",
    text: "无需拥有大型社群。只要愿意把Bitunix分享给身边或社群中的真实用户，就可以申请加入大使计划。",
    textEn: "You do not need a large audience. If you are ready to introduce Bitunix to genuine users in your network, you are welcome to apply.",
    note: "每一位符合条件的新用户，都会计入发起邀请的大使成果。",
    noteEn: "Every qualified new user is credited to the ambassador who made the introduction.",
    codeEs: "USUARIO INDIVIDUAL",
    titleEs: "Convierte recomendaciones auténticas en crecimiento",
    textEs: "No necesitas una audiencia grande. Si quieres presentar Bitunix a usuarios reales de tu entorno, puedes solicitar unirte al programa.",
    noteEs: "Cada nuevo usuario cualificado se atribuye al embajador que realizó la recomendación.",
    codePt: "USUÁRIO INDIVIDUAL",
    titlePt: "Transforme recomendações autênticas em crescimento",
    textPt: "Você não precisa ter um público grande. Se deseja apresentar a Bitunix a usuários reais da sua rede, pode se candidatar ao programa.",
    notePt: "Cada novo usuário qualificado é atribuído ao embaixador que fez a indicação.",
    kind: "user",
  },
  {
    code: "合作伙伴",
    codeEn: "PARTNER",
    title: "现有代理 / KOL",
    titleEn: "Existing partner or KOL",
    text: "您的用户成为大使后，后续邀请仍会延续在现有合作体系中，让社群里的每一份影响力继续为您带来增长。",
    textEn: "When someone in your network becomes an ambassador, future referrals remain connected to the existing partnership structure.",
    note: "原有合作关系持续保留，大使的真实邀请同样获得认可。",
    noteEn: "Existing partner relationships remain intact while genuine ambassador referrals are recognised.",
    codeEs: "SOCIO",
    titleEs: "Socio o KOL actual",
    textEs: "Cuando alguien de tu red se convierte en embajador, sus futuros referidos siguen vinculados a la estructura de colaboración existente.",
    noteEs: "Las relaciones de colaboración actuales se mantienen y los referidos auténticos del embajador también se reconocen.",
    codePt: "PARCEIRO",
    titlePt: "Parceiro ou KOL atual",
    textPt: "Quando alguém da sua rede se torna embaixador, as futuras indicações continuam vinculadas à estrutura de parceria existente.",
    notePt: "As relações de parceria existentes são preservadas, e as indicações autênticas do embaixador também são reconhecidas.",
    kind: "partner",
  },
];

const publicRules = [
  ["参与范围", "首期面向拉丁美洲、菲律宾、泰国和印度的指定用户开放。提交申请后，最终资格以官方审核结果为准。"],
  ["达标条件", "好友须通过你的专属链接或邀请码首次注册，完成100 USDT合格外部净入金与至少1笔有效交易。"],
  ["资格审核", "好友完成条件后进入T+7观察。平台将结合账号、活动与交易记录确认是否为真实有效的新用户。"],
  ["奖励标准", "每位通过审核的合格新用户，可为发起邀请的大使带来10 USDT一次性奖励。"],
  ["邀请归因", "邀请关系以好友首次注册时使用的链接或邀请码为准，已注册账号无法事后补填或变更。"],
  ["发放与去重", "奖励通过审核后纳入最近一期周度发放；同一受邀用户的同类奖励仅结算一次。"],
];

const publicRulesEn = [
  ["Who can join", "The first phase is open to selected users in Latin America, the Philippines, Thailand, and India. Final eligibility is subject to official review."],
  ["Qualification requirements", "A friend must register for the first time through your link or code, make at least 100 USDT in qualified external net deposits, and complete one qualified trade."],
  ["Eligibility review", "After completing the requirements, the referral enters a T+7 observation period. Account, campaign, and trading records are reviewed to confirm a genuine new user."],
  ["Reward", "Each approved qualified new user earns the referring ambassador a one-time reward of 10 USDT."],
  ["Referral attribution", "Attribution is based on the link or code used at first registration. Existing accounts cannot add or change a referral afterwards."],
  ["Payout and deduplication", "Approved rewards enter the next weekly payout cycle. The same invited user can receive each category of acquisition reward only once."],
];

const publicRulesEs = [
  ["Quién puede participar", "La primera fase está abierta a usuarios seleccionados de Latinoamérica, Filipinas, Tailandia e India. La elegibilidad final está sujeta a revisión oficial."],
  ["Requisitos de cualificación", "El amigo debe registrarse por primera vez mediante tu enlace o código, realizar al menos 100 USDT en depósitos externos netos cualificados y completar una operación válida."],
  ["Revisión de elegibilidad", "Tras cumplir los requisitos, el referido entra en un período de observación T+7. Se revisan la cuenta, la campaña y las operaciones para confirmar que se trata de un nuevo usuario real."],
  ["Recompensa", "Cada nuevo usuario cualificado y aprobado genera para el embajador una recompensa única de 10 USDT."],
  ["Atribución del referido", "La atribución se basa en el enlace o código utilizado durante el primer registro. Las cuentas existentes no pueden añadir ni cambiar un referido posteriormente."],
  ["Pago y deduplicación", "Las recompensas aprobadas entran en el siguiente ciclo de pago semanal. El mismo usuario invitado solo puede recibir una vez cada categoría de recompensa de adquisición."],
];

const publicRulesPt = [
  ["Quem pode participar", "A primeira fase está aberta a usuários selecionados da América Latina, Filipinas, Tailândia e Índia. A elegibilidade final está sujeita à análise oficial."],
  ["Requisitos de qualificação", "O amigo deve se cadastrar pela primeira vez usando seu link ou código, realizar pelo menos 100 USDT em depósitos externos líquidos qualificados e concluir uma negociação válida."],
  ["Análise de elegibilidade", "Após cumprir os requisitos, a indicação entra em um período de observação T+7. A conta, a campanha e as negociações são analisadas para confirmar que se trata de um novo usuário real."],
  ["Recompensa", "Cada novo usuário qualificado e aprovado gera para o embaixador uma recompensa única de 10 USDT."],
  ["Atribuição da indicação", "A atribuição é baseada no link ou código usado no primeiro cadastro. Contas existentes não podem adicionar ou alterar uma indicação posteriormente."],
  ["Pagamento e deduplicação", "As recompensas aprovadas entram no próximo ciclo de pagamento semanal. O mesmo usuário convidado só pode receber uma vez cada categoria de recompensa de aquisição."],
];

const faqs = [
  ["需要是KOL或者拥有大量粉丝才能参加吗？", "不需要。我们更看重真实的本地连接、稳定的沟通能力以及邀请真实用户的意愿。最终资格以申请审核结果为准。"],
  ["目前哪些国家和地区可以参加？", "首期仅面向拉丁美洲、菲律宾、泰国和印度的指定用户开放。平台会结合账号归属地区及申请信息进行审核，其他地区暂不在本期范围内。"],
  ["提交申请后就会自动成为大使吗？", "不会。提交申请只代表进入资格审核，账号不会立即发生变化。审核通过后，你会收到大使邀请方式和对应地区的官方支持入口。"],
  ["每邀请一位好友就一定能获得10 USDT吗？", "好友需要完成首次注册、100 USDT合格外部净入金、至少1笔有效交易，并通过T+7审核，才会被认定为合格新用户。"],
  ["10 USDT奖励发给大使还是受邀好友？", "本计划的10 USDT是大使任务奖励，发放给完成有效邀请的大使。受邀好友可参与的其他活动与权益，以对应活动页面说明为准。"],
  ["现有代理或KOL可以参加吗？", "可以提交申请。现有代理/KOL继续使用原有邀请方式，原有合作关系不会因参加本计划而自动改变；符合条件的真实邀请可计入本计划成果。"],
  ["我的用户成为大使，会影响原有代理关系吗？", "不会。用户成为大使后，其后续邀请仍会延续在现有合作体系中；同时，合格新用户会计入实际发起邀请的大使成果。"],
  ["不确定自己的账号归属，也可以申请吗？", "可以。普通用户无需判断自己属于官网还是代理体系，直接以普通用户身份提交即可。现有账号关系不会因提交申请自动改变，我们会在审核时为你确认合适的参与方式。"],
  ["普通用户原有的官网20% Referral权益会受影响吗？", "有可能。普通用户获批并开通大使邀请权限后，官网默认20% Referral权益可能不再适用。提交申请本身不会立即调整账号；如果你在意这项权益，请在报名信息中注明，我们会在开通前与你确认。"],
  ["大使获得的是持续奖励吗？", "本计划按照合格新用户数量提供一次性任务奖励，不是持续交易奖励。每位合格新用户通过审核后，对应大使可获得10 USDT。"],
  ["奖励什么时候发放？", "受邀用户完成全部条件后进入T+7观察。通过审核的奖励将纳入最近一期周度发奖，无需主动领取。"],
  ["好友已经注册，可以补填我的邀请码吗？", "原则上不可以。好友应当先打开你的指定链接或填写邀请码，再完成首次注册。"],
  ["为什么完成任务后还需要T+7审核？", "T+7用于确认注册、入金和交易行为真实有效。批量注册、关联账号、重复设备或IP、循环资金及其他异常行为，可能不会被计入奖励。"],
  ["同一位好友可以重复计算奖励吗？", "不可以。同一受邀用户的同类拉新奖励原则上只结算一次，并可能与同期活动进行资格去重。最终以平台审核记录为准。"],
  ["申请通过后可以获得哪些支持？", "你将获得对应地区的官方社群入口、邀请方式教程、活动说明、内容素材、AI增长工具及线上交流支持。线下活动将根据各地区情况逐步开放。"],
];

const faqsEn = [
  ["Do I need to be a KOL or have a large following?", "No. We value genuine local connections, reliable communication, and a willingness to introduce real users. Final participation is subject to review."],
  ["Which markets can join?", "The first phase is open to selected users in Latin America, the Philippines, Thailand, and India. Other regions are not included in this phase."],
  ["Do I become an ambassador immediately after applying?", "No. Your submission enters an eligibility review. Once approved, you will receive your ambassador referral method and official regional support access."],
  ["Will every friend I invite earn 10 USDT?", "The friend must be a first-time registrant, make 100 USDT in qualified external net deposits, complete at least one qualified trade, and pass the T+7 review."],
  ["Who receives the 10 USDT reward?", "The 10 USDT is an ambassador task reward paid to the ambassador who completed the qualified referral. Other user promotions follow their own campaign terms."],
  ["Can existing partners or KOLs join?", "Yes. Existing partners and KOLs continue using their current referral setup. Applying does not automatically change an existing partnership."],
  ["Will a user's ambassador account affect an existing partner relationship?", "No. Future referrals continue within the existing partnership structure, while qualified new users are also credited to the ambassador who made the introduction."],
  ["Can I apply if I do not know how my account is classified?", "Yes. Apply as an individual user. Your current account relationship will not change simply because you submit an application."],
  ["Could an individual user's existing 20% referral benefit change?", "Possibly. Once ambassador permissions are enabled, the default 20% website referral benefit may no longer apply. We will confirm with you before activation if requested."],
  ["Are ambassador rewards recurring?", "No. This program pays a one-time task reward for each qualified new user rather than an ongoing trading reward."],
  ["When are rewards paid?", "After all requirements are completed, the referral enters a T+7 review. Approved rewards are included in the next weekly payout automatically."],
  ["Can a friend add my referral code after registering?", "Generally no. The friend should open your designated link or enter your code before completing their first registration."],
  ["Why is there a T+7 review?", "The review confirms that registration, deposit, and trading activity are genuine. Batch registrations, related accounts, repeated devices or IPs, circular funds, and other abnormal behaviour may be excluded."],
  ["Can the same friend be counted more than once?", "No. The same invited user is generally settled only once for each acquisition reward category and may be deduplicated against concurrent campaigns."],
  ["What support is available after approval?", "You will receive regional community access, referral guides, campaign information, content assets, AI growth tools, and online support. Offline activities will open gradually by region."],
];

const faqsEs = [
  ["¿Necesito ser KOL o tener muchos seguidores?", "No. Valoramos las conexiones locales auténticas, una comunicación constante y la voluntad de presentar usuarios reales. La participación final está sujeta a revisión."],
  ["¿Qué mercados pueden participar?", "La primera fase está abierta a usuarios seleccionados de Latinoamérica, Filipinas, Tailandia e India. Otras regiones no están incluidas en esta fase."],
  ["¿Me convierto en embajador inmediatamente después de solicitarlo?", "No. Tu solicitud pasa a una revisión de elegibilidad. Tras la aprobación, recibirás tu método de referido y acceso al soporte oficial de tu región."],
  ["¿Cada amigo que invite generará 10 USDT?", "El amigo debe ser un usuario nuevo, realizar 100 USDT en depósitos externos netos cualificados, completar al menos una operación válida y superar la revisión T+7."],
  ["¿Quién recibe la recompensa de 10 USDT?", "Los 10 USDT son una recompensa por tarea que se paga al embajador que completó el referido cualificado. Otras promociones para usuarios se rigen por sus propias condiciones."],
  ["¿Pueden participar socios o KOL actuales?", "Sí. Los socios y KOL actuales siguen usando su configuración de referidos vigente. Solicitar participar no modifica automáticamente una colaboración existente."],
  ["¿La cuenta de embajador de un usuario afecta a una relación de socio existente?", "No. Los futuros referidos continúan dentro de la estructura de colaboración existente, mientras que los nuevos usuarios cualificados también se atribuyen al embajador que realizó la recomendación."],
  ["¿Puedo solicitarlo si no sé cómo está clasificada mi cuenta?", "Sí. Solicita participar como usuario individual. La relación actual de tu cuenta no cambiará simplemente por enviar una solicitud."],
  ["¿Puede cambiar el beneficio de referido del 20 % de un usuario individual?", "Es posible. Cuando se activan los permisos de embajador, el beneficio de referido predeterminado del 20 % puede dejar de aplicarse. Si lo solicitas, lo confirmaremos contigo antes de la activación."],
  ["¿Las recompensas de embajador son recurrentes?", "No. Este programa ofrece una recompensa única por tarea para cada nuevo usuario cualificado, no una recompensa continua por operaciones."],
  ["¿Cuándo se pagan las recompensas?", "Después de completar todos los requisitos, el referido entra en una revisión T+7. Las recompensas aprobadas se incluyen automáticamente en el siguiente pago semanal."],
  ["¿Puede un amigo añadir mi código después de registrarse?", "Por lo general, no. El amigo debe abrir tu enlace designado o introducir tu código antes de completar su primer registro."],
  ["¿Por qué existe una revisión T+7?", "La revisión confirma que el registro, el depósito y la actividad de trading sean reales. Los registros masivos, cuentas relacionadas, dispositivos o IP repetidos, fondos circulares y otras conductas anómalas pueden quedar excluidos."],
  ["¿Puede contarse al mismo amigo más de una vez?", "No. Por lo general, el mismo usuario invitado solo se liquida una vez por cada categoría de recompensa y puede deduplicarse frente a campañas simultáneas."],
  ["¿Qué soporte está disponible tras la aprobación?", "Recibirás acceso a la comunidad regional, guías de referidos, información de campañas, recursos de contenido, herramientas de IA y soporte en línea. Las actividades presenciales se abrirán gradualmente según la región."],
];

const faqsPt = [
  ["Preciso ser KOL ou ter muitos seguidores?", "Não. Valorizamos conexões locais autênticas, comunicação consistente e disposição para apresentar usuários reais. A participação final está sujeita à análise."],
  ["Quais mercados podem participar?", "A primeira fase está aberta a usuários selecionados da América Latina, Filipinas, Tailândia e Índia. Outras regiões não estão incluídas nesta fase."],
  ["Eu me torno embaixador imediatamente após me candidatar?", "Não. Sua candidatura passa por uma análise de elegibilidade. Após a aprovação, você receberá seu método de indicação e acesso ao suporte oficial da sua região."],
  ["Cada amigo que eu convidar vai gerar 10 USDT?", "O amigo deve ser um novo usuário, realizar 100 USDT em depósitos externos líquidos qualificados, concluir pelo menos uma negociação válida e passar pela análise T+7."],
  ["Quem recebe a recompensa de 10 USDT?", "Os 10 USDT são uma recompensa por tarefa paga ao embaixador que concluiu a indicação qualificada. Outras promoções para usuários seguem seus próprios termos."],
  ["Parceiros ou KOLs atuais podem participar?", "Sim. Parceiros e KOLs atuais continuam usando sua configuração de indicação vigente. A candidatura não altera automaticamente uma parceria existente."],
  ["A conta de embaixador de um usuário afeta uma relação de parceria existente?", "Não. As futuras indicações continuam dentro da estrutura de parceria existente, enquanto os novos usuários qualificados também são atribuídos ao embaixador que fez a indicação."],
  ["Posso me candidatar se não souber como minha conta está classificada?", "Sim. Candidate-se como usuário individual. A relação atual da sua conta não mudará simplesmente porque você enviou uma candidatura."],
  ["O benefício de indicação de 20% de um usuário individual pode mudar?", "É possível. Quando as permissões de embaixador são ativadas, o benefício padrão de indicação de 20% pode deixar de se aplicar. Se solicitado, confirmaremos isso com você antes da ativação."],
  ["As recompensas de embaixador são recorrentes?", "Não. Este programa paga uma recompensa única por tarefa para cada novo usuário qualificado, e não uma recompensa contínua por negociações."],
  ["Quando as recompensas são pagas?", "Após o cumprimento de todos os requisitos, a indicação entra em uma análise T+7. As recompensas aprovadas são incluídas automaticamente no próximo pagamento semanal."],
  ["Um amigo pode adicionar meu código depois de se cadastrar?", "Em geral, não. O amigo deve abrir seu link designado ou inserir seu código antes de concluir o primeiro cadastro."],
  ["Por que existe uma análise T+7?", "A análise confirma que o cadastro, o depósito e a atividade de negociação são reais. Cadastros em massa, contas relacionadas, dispositivos ou IPs repetidos, fundos circulares e outras condutas anormais podem ser excluídos."],
  ["O mesmo amigo pode ser contado mais de uma vez?", "Não. Em geral, o mesmo usuário convidado é contabilizado apenas uma vez por categoria de recompensa e pode ser deduplicado em relação a campanhas simultâneas."],
  ["Qual suporte está disponível após a aprovação?", "Você receberá acesso à comunidade regional, guias de indicação, informações de campanhas, materiais de conteúdo, ferramentas de IA e suporte online. As atividades presenciais serão abertas gradualmente por região."],
];

const accountGuidance: Record<AccountType, string> = {
  "我是 KOL / Bitunix 合作伙伴": "我已经与 Bitunix 建立合作关系，拥有自己的社群、内容渠道或用户基础，希望进一步放大影响力。",
  "我是普通用户": "我想积极了解 Bitunix 大使计划，从真实分享开始，逐步成长为有影响力的社区连接者。",
};

const accountGuidanceEn: Record<AccountType, string> = {
  "我是 KOL / Bitunix 合作伙伴": "I already work with Bitunix and have a community, content channel, or user base that I want to grow further.",
  "我是普通用户": "I want to learn about the ambassador program, start with genuine sharing, and grow into an influential community connector.",
};

const accountLabelsEn: Record<AccountType, string> = {
  "我是 KOL / Bitunix 合作伙伴": "I am a KOL or Bitunix partner",
  "我是普通用户": "I am an individual user",
};

const accountGuidanceEs: Record<AccountType, string> = {
  "我是 KOL / Bitunix 合作伙伴": "Ya colaboro con Bitunix y tengo una comunidad, un canal de contenido o una base de usuarios que quiero seguir desarrollando.",
  "我是普通用户": "Quiero conocer el programa de embajadores, empezar con recomendaciones auténticas y crecer como referente de mi comunidad.",
};

const accountLabelsEs: Record<AccountType, string> = {
  "我是 KOL / Bitunix 合作伙伴": "Soy KOL o socio de Bitunix",
  "我是普通用户": "Soy un usuario individual",
};

const accountGuidancePt: Record<AccountType, string> = {
  "我是 KOL / Bitunix 合作伙伴": "Já trabalho com a Bitunix e tenho uma comunidade, um canal de conteúdo ou uma base de usuários que quero desenvolver ainda mais.",
  "我是普通用户": "Quero conhecer o programa de embaixadores, começar com recomendações autênticas e crescer como referência na minha comunidade.",
};

const accountLabelsPt: Record<AccountType, string> = {
  "我是 KOL / Bitunix 合作伙伴": "Sou KOL ou parceiro da Bitunix",
  "我是普通用户": "Sou um usuário individual",
};

function HeroGlobeCanvas({ market }: { market: HeroMarket | null }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const geometryRef = useRef<CountryGeometry[]>([]);
  const marketRef = useRef(market);
  const previousMarketRef = useRef<HeroMarket | null>(null);
  const cameraAnimatingRef = useRef(false);
  const cameraRef = useRef({ lon: 82, lat: 22, zoom: .92 });

  useEffect(() => {
    marketRef.current = market;
  }, [market]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let disposed = false;
    let frame = 0;
    let previousFrame = performance.now();

    const project = (lon: number, lat: number, width: number, height: number) => {
      const camera = cameraRef.current;
      const lambda = (lon - camera.lon) * Math.PI / 180;
      const phi = lat * Math.PI / 180;
      const phi0 = camera.lat * Math.PI / 180;
      const cosPhi = Math.cos(phi);
      const z = Math.sin(phi0) * Math.sin(phi) + Math.cos(phi0) * cosPhi * Math.cos(lambda);
      const radius = Math.min(width, height) * .43 * camera.zoom;
      return {
        x: width * .52 + radius * cosPhi * Math.sin(lambda),
        y: height * .51 - radius * (Math.cos(phi0) * Math.sin(phi) - Math.sin(phi0) * cosPhi * Math.cos(lambda)),
        visible: z > -.015,
        z,
      };
    };

    const appendLine = (context: CanvasRenderingContext2D, points: GeoPoint[], width: number, height: number) => {
      let drawing = false;
      points.forEach(([lon, lat]) => {
        const point = project(lon, lat, width, height);
        if (!point.visible) {
          drawing = false;
          return;
        }
        if (!drawing) context.moveTo(point.x, point.y);
        else context.lineTo(point.x, point.y);
        drawing = true;
      });
    };

    const appendCountry = (context: CanvasRenderingContext2D, country: CountryGeometry, width: number, height: number) => {
      country.polygons.forEach((polygon) => polygon.forEach((ring) => {
        let drawing = false;
        ring.forEach(([lon, lat]) => {
          const point = project(lon, lat, width, height);
          if (!point.visible) {
            drawing = false;
            return;
          }
          if (!drawing) context.moveTo(point.x, point.y);
          else context.lineTo(point.x, point.y);
          drawing = true;
        });
        if (drawing) context.closePath();
      }));
    };

    const drawEnergyLink = (
      context: CanvasRenderingContext2D,
      from: { x: number; y: number },
      to: { x: number; y: number },
      now: number,
      offset: number,
    ) => {
      const distance = Math.hypot(to.x - from.x, to.y - from.y);
      const control = {
        x: (from.x + to.x) / 2,
        y: (from.y + to.y) / 2 - Math.min(92, distance * .2),
      };
      context.beginPath();
      context.moveTo(from.x, from.y);
      context.quadraticCurveTo(control.x, control.y, to.x, to.y);
      context.strokeStyle = "rgba(183,255,53,.2)";
      context.lineWidth = .72;
      context.stroke();

      const progress = (now / 1900 + offset) % 1;
      const inverse = 1 - progress;
      const x = inverse * inverse * from.x + 2 * inverse * progress * control.x + progress * progress * to.x;
      const y = inverse * inverse * from.y + 2 * inverse * progress * control.y + progress * progress * to.y;
      context.beginPath();
      context.arc(x, y, 2.2, 0, Math.PI * 2);
      context.fillStyle = "rgba(210,255,119,.86)";
      context.shadowColor = "#b7ff35";
      context.shadowBlur = 9;
      context.fill();
      context.shadowBlur = 0;
    };

    const draw = (now: number) => {
      if (disposed) return;
      const elapsed = Math.min(42, now - previousFrame);
      previousFrame = now;
      if (!marketRef.current && !cameraAnimatingRef.current) {
        cameraRef.current.lon = (cameraRef.current.lon + elapsed * .00155 + 540) % 360 - 180;
      }
      const rect = canvas.getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const pixelWidth = Math.max(1, Math.round(rect.width * ratio));
      const pixelHeight = Math.max(1, Math.round(rect.height * ratio));
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
      }
      const context = canvas.getContext("2d");
      if (!context) return;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, rect.width, rect.height);

      const radius = Math.min(rect.width, rect.height) * .43 * cameraRef.current.zoom;
      const centerX = rect.width * .52;
      const centerY = rect.height * .51;
      const ocean = context.createRadialGradient(centerX - radius * .28, centerY - radius * .3, radius * .08, centerX, centerY, radius);
      ocean.addColorStop(0, "rgba(35,68,19,.92)");
      ocean.addColorStop(.46, "rgba(7,23,9,.96)");
      ocean.addColorStop(.82, "rgba(2,10,4,.985)");
      ocean.addColorStop(1, "rgba(0,4,1,1)");

      context.save();
      context.shadowColor = "rgba(183,255,53,.16)";
      context.shadowBlur = 22;
      context.beginPath();
      context.arc(centerX, centerY, radius, 0, Math.PI * 2);
      context.fillStyle = ocean;
      context.fill();
      context.shadowBlur = 0;
      context.clip();

      const horizonShade = context.createLinearGradient(centerX - radius, centerY, centerX + radius, centerY);
      horizonShade.addColorStop(0, "rgba(0,4,1,.8)");
      horizonShade.addColorStop(.34, "rgba(7,23,9,.14)");
      horizonShade.addColorStop(.7, "rgba(71,112,25,.035)");
      horizonShade.addColorStop(1, "rgba(0,3,1,.68)");
      context.fillStyle = horizonShade;
      context.fillRect(centerX - radius, centerY - radius, radius * 2, radius * 2);

      context.strokeStyle = "rgba(183,255,53,.055)";
      context.lineWidth = .55;
      for (let lat = -60; lat <= 60; lat += 30) {
        context.beginPath();
        appendLine(context, Array.from({ length: 145 }, (_, index) => [-180 + index * 2.5, lat] as GeoPoint), rect.width, rect.height);
        context.stroke();
      }
      for (let lon = -180; lon < 180; lon += 30) {
        context.beginPath();
        appendLine(context, Array.from({ length: 73 }, (_, index) => [lon, -90 + index * 2.5] as GeoPoint), rect.width, rect.height);
        context.stroke();
      }

      const activeMarket = marketRef.current;
      const selectedIds = new Set(activeMarket?.countries.map((country) => country.id) ?? []);

      context.beginPath();
      geometryRef.current.forEach((country) => {
        appendCountry(context, country, rect.width, rect.height);
      });
      context.fillStyle = "rgba(82,129,61,.065)";
      context.strokeStyle = "rgba(179,219,147,.13)";
      context.lineWidth = .48;
      context.fill("evenodd");
      context.stroke();

      context.save();
      context.clip("evenodd");
      context.fillStyle = "rgba(185,231,133,.28)";
      const dotStep = Math.max(3.5, 5.2 / Math.max(.9, cameraRef.current.zoom));
      for (let y = centerY - radius; y <= centerY + radius; y += dotStep) {
        const stagger = Math.round(y / dotStep) % 2 ? dotStep / 2 : 0;
        for (let x = centerX - radius + stagger; x <= centerX + radius; x += dotStep) {
          const dx = x - centerX;
          const dy = y - centerY;
          if (dx * dx + dy * dy <= radius * radius) context.fillRect(x, y, .72, .72);
        }
      }
      context.fillStyle = "rgba(211,255,157,.38)";
      const signalStep = dotStep * 4;
      for (let y = centerY - radius; y <= centerY + radius; y += signalStep) {
        const stagger = Math.round(y / signalStep) % 2 ? signalStep * .46 : 0;
        for (let x = centerX - radius + stagger; x <= centerX + radius; x += signalStep) {
          const dx = x - centerX;
          const dy = y - centerY;
          if (dx * dx + dy * dy <= radius * radius) context.fillRect(x, y, 1.05, 1.05);
        }
      }
      context.restore();

      context.beginPath();
      geometryRef.current.forEach((country) => {
        if (!selectedIds.has(country.id)) return;
        appendCountry(context, country, rect.width, rect.height);
      });
      if (selectedIds.size) {
        context.shadowColor = "rgba(183,255,53,.46)";
        context.shadowBlur = 11;
        context.fillStyle = "rgba(183,255,53,.055)";
        context.strokeStyle = "rgba(215,255,132,.78)";
        context.lineWidth = 1.25;
        context.fill("evenodd");
        context.stroke();
        context.shadowBlur = 0;

        context.beginPath();
        geometryRef.current.forEach((country) => {
          if (!selectedIds.has(country.id)) return;
          appendCountry(context, country, rect.width, rect.height);
        });
        context.save();
        context.clip("evenodd");
        context.fillStyle = "rgba(210,255,126,.52)";
        const focusDotStep = Math.max(3.1, 4.4 / Math.max(1, cameraRef.current.zoom));
        for (let y = centerY - radius; y <= centerY + radius; y += focusDotStep) {
          const stagger = Math.round(y / focusDotStep) % 2 ? focusDotStep / 2 : 0;
          for (let x = centerX - radius + stagger; x <= centerX + radius; x += focusDotStep) {
            const dx = x - centerX;
            const dy = y - centerY;
            if (dx * dx + dy * dy <= radius * radius) context.fillRect(x, y, .82, .82);
          }
        }
        context.fillStyle = "rgba(232,255,184,.68)";
        const focusSignalStep = focusDotStep * 4;
        for (let y = centerY - radius; y <= centerY + radius; y += focusSignalStep) {
          const stagger = Math.round(y / focusSignalStep) % 2 ? focusSignalStep * .44 : 0;
          for (let x = centerX - radius + stagger; x <= centerX + radius; x += focusSignalStep) {
            const dx = x - centerX;
            const dy = y - centerY;
            if (dx * dx + dy * dy <= radius * radius) context.fillRect(x, y, 1.1, 1.1);
          }
        }
        context.restore();
      }
      context.restore();

      context.beginPath();
      context.arc(centerX, centerY, radius, 0, Math.PI * 2);
      const rim = context.createLinearGradient(centerX - radius, centerY, centerX + radius, centerY);
      rim.addColorStop(0, "rgba(183,255,53,.11)");
      rim.addColorStop(.28, "rgba(215,255,150,.31)");
      rim.addColorStop(.68, "rgba(183,255,53,.17)");
      rim.addColorStop(1, "rgba(183,255,53,.05)");
      context.strokeStyle = rim;
      context.lineWidth = .85;
      context.shadowColor = "rgba(183,255,53,.12)";
      context.shadowBlur = 5;
      context.stroke();
      context.shadowBlur = 0;

      const globalLocations = [
        { lon: 55.3, lat: 25.2 },
        { lon: 78.9, lat: 21.5 },
        { lon: 100.5, lat: 13.7 },
        { lon: 103.8, lat: 1.35 },
        { lon: 121, lat: 14.4 },
        { lon: 139.7, lat: 35.7 },
        { lon: 151.2, lat: -33.8 },
      ].map((location) => project(location.lon, location.lat, rect.width, rect.height)).filter((point) => point.visible);

      if (!activeMarket && globalLocations.length > 1) {
        const hub = globalLocations[Math.min(3, globalLocations.length - 1)];
        globalLocations.forEach((point, index) => {
          if (point === hub) return;
          drawEnergyLink(context, hub, point, now, index * .17);
        });
        globalLocations.forEach((point, index) => {
          const pulse = .5 + Math.sin(now / 420 + index) * .24;
          context.beginPath();
          context.arc(point.x, point.y, 2.3 + pulse, 0, Math.PI * 2);
          context.fillStyle = "rgba(202,255,105,.7)";
          context.shadowColor = "#b7ff35";
          context.shadowBlur = 7;
          context.fill();
          context.shadowBlur = 0;
        });
      }

      if (activeMarket) {
        const pulse = now / 1000;
        const projectedCountries = activeMarket.countries.map((country) => ({
          ...country,
          point: project(country.lon, country.lat, rect.width, rect.height),
        })).filter((country) => country.point.visible);
        if (projectedCountries.length > 1) {
          const hub = projectedCountries[Math.floor(projectedCountries.length / 2)].point;
          projectedCountries.forEach((country, index) => {
            if (country.point === hub) return;
            drawEnergyLink(context, hub, country.point, now, index * .11);
          });
        } else if (projectedCountries[0]) {
          const hub = projectedCountries[0].point;
          [-2.45, -1.55, -.5, .55, 1.55, 2.55].forEach((angle, index) => {
            const target = {
              x: centerX + Math.cos(angle) * radius * .62,
              y: centerY + Math.sin(angle) * radius * .48,
            };
            drawEnergyLink(context, hub, target, now, index * .14);
            context.beginPath();
            context.arc(target.x, target.y, 2.2, 0, Math.PI * 2);
            context.fillStyle = "rgba(183,255,53,.52)";
            context.fill();
          });
        }
        activeMarket.countries.forEach((country, index) => {
          const point = project(country.lon, country.lat, rect.width, rect.height);
          if (!point.visible) return;
          const phase = (pulse + index * .13) % 1;
          context.beginPath();
          context.arc(point.x, point.y, 8 + phase * 15, 0, Math.PI * 2);
          context.strokeStyle = `rgba(183,255,53,${.38 * (1 - phase)})`;
          context.lineWidth = .8;
          context.stroke();
          context.beginPath();
          context.arc(point.x, point.y, 3.7, 0, Math.PI * 2);
          context.fillStyle = "rgba(183,255,53,.9)";
          context.shadowColor = "#b7ff35";
          context.shadowBlur = 9;
          context.fill();
          context.shadowBlur = 0;

          context.font = `500 ${activeMarket.code === "LATAM" ? 11 : 14}px system-ui, sans-serif`;
          const labelWidth = context.measureText(country.name).width + 18;
          const labelHeight = activeMarket.code === "LATAM" ? 24 : 30;
          const labelX = Math.min(rect.width - labelWidth - 6, point.x + 10);
          const labelY = Math.max(8, point.y - labelHeight / 2);
          context.fillStyle = "rgba(2,7,3,.76)";
          context.strokeStyle = "rgba(183,255,53,.25)";
          context.lineWidth = 1;
          context.beginPath();
          context.roundRect(labelX, labelY, labelWidth, labelHeight, 4);
          context.fill();
          context.stroke();
          context.fillStyle = "rgba(239,246,234,.94)";
          context.textBaseline = "middle";
          context.fillText(country.name, labelX + 9, labelY + labelHeight / 2);
        });
      }
      frame = window.requestAnimationFrame(draw);
    };

    loadWorldGeometry().then((geometry) => {
      if (!disposed) geometryRef.current = geometry;
    }).catch(() => {
      // The dynamic sphere remains visible if the public geometry mirrors are unavailable.
    });
    frame = window.requestAnimationFrame(draw);
    return () => {
      disposed = true;
      window.cancelAnimationFrame(frame);
    };
  }, []);

  useEffect(() => {
    const previousMarket = previousMarketRef.current;
    previousMarketRef.current = market;
    const delay = market && !previousMarket ? 260 : 0;
    let frame = 0;
    const timer = window.setTimeout(() => {
      const start = { ...cameraRef.current };
      const next = market
        ? { lon: market.center[0], lat: market.center[1], zoom: market.zoom }
        : { lon: 82, lat: 22, zoom: .92 };
      const startedAt = performance.now();
      const duration = market ? 1450 : 1120;
      cameraAnimatingRef.current = true;
      const animateCamera = (now: number) => {
        const raw = Math.min(1, (now - startedAt) / duration);
        const eased = raw < .5 ? 4 * raw * raw * raw : 1 - Math.pow(-2 * raw + 2, 3) / 2;
        let longitudeDelta = next.lon - start.lon;
        if (longitudeDelta > 180) longitudeDelta -= 360;
        if (longitudeDelta < -180) longitudeDelta += 360;
        cameraRef.current = {
          lon: start.lon + longitudeDelta * eased,
          lat: start.lat + (next.lat - start.lat) * eased,
          zoom: start.zoom + (next.zoom - start.zoom) * eased,
        };
        if (raw < 1) frame = window.requestAnimationFrame(animateCamera);
        else cameraAnimatingRef.current = false;
      };
      frame = window.requestAnimationFrame(animateCamera);
    }, delay);
    return () => {
      window.clearTimeout(timer);
      window.cancelAnimationFrame(frame);
      cameraAnimatingRef.current = false;
    };
  }, [market]);

  return <canvas ref={canvasRef} className="market-map-canvas" aria-hidden="true" />;
}

function Brand({ language }: { language: SiteLanguage }) {
  return (
    <a className="brand" href="#top" aria-label={localeText(language, "Bitunix 大使计划首页", "Bitunix Ambassador home", "Inicio del Programa de Embajadores Bitunix", "Início do Programa de Embaixadores Bitunix")}>
      <span className="brand-logo" aria-hidden="true" />
      <span className="brand-divider" />
      <span className="brand-program">{localeText(language, "大使计划", "AMBASSADOR", "EMBAJADORES", "EMBAIXADORES")}</span>
    </a>
  );
}

function ToggleChip({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button type="button" className={"choice-chip " + (active ? "is-active" : "")} onClick={onClick} aria-pressed={active}>
      <span className="choice-indicator">{active ? "✓" : "+"}</span>{label}
    </button>
  );
}

function CommunityHubModal({
  open,
  onClose,
  onApply,
  onNavigate,
  language,
  onLanguageChange,
  selectedRegion,
  onRegionChange,
}: {
  open: boolean;
  onClose: () => void;
  onApply: () => void;
  onNavigate: (sectionId: "faq" | "reward") => void;
  language: SiteLanguage;
  onLanguageChange: (language: SiteLanguage) => void;
  selectedRegion: RegionName;
  onRegionChange: (region: RegionName) => void;
}) {
  const l = (zh: string, english: string, spanish: string, portuguese: string) => localeText(language, zh, english, spanish, portuguese);
  const dialogRef = useRef<HTMLElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const activeRegion = regions.find((region) => region.name === selectedRegion) ?? regions[0];
  const activeCommunity = telegramCommunities[activeRegion.name];
  const activeRegionName = l(activeRegion.name, activeRegion.nameEn, activeRegion.nameEs, activeRegion.namePt);
  const activeRegionLanguages = language === "zh" ? toTraditionalChinese(supportRegionLanguages[activeRegion.name]) : activeRegion.note;
  const closeWithReset = useCallback(() => {
    onClose();
  }, [onClose]);
  const applyWithReset = () => {
    onApply();
  };
  const navigateWithReset = (sectionId: "faq" | "reward") => {
    onNavigate(sectionId);
  };

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const dialog = dialogRef.current;
    const backdrop = dialog?.parentElement;
    const backgroundSiblings = backdrop?.parentElement
      ? Array.from(backdrop.parentElement.children).filter((element) => element !== backdrop) as HTMLElement[]
      : [];
    const siblingState = backgroundSiblings.map((element) => ({
      element,
      inert: element.hasAttribute("inert"),
      ariaHidden: element.getAttribute("aria-hidden"),
    }));

    closeButtonRef.current?.focus();
    backgroundSiblings.forEach((element) => {
      element.setAttribute("inert", "");
      element.setAttribute("aria-hidden", "true");
    });

    const focusableSelector = "button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeWithReset();
        return;
      }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(focusableSelector));
      if (focusable.length === 0) {
        event.preventDefault();
        dialogRef.current.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (!dialogRef.current.contains(active)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && (active === first || active === dialogRef.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    const onFocusIn = (event: FocusEvent) => {
      if (dialogRef.current && !dialogRef.current.contains(event.target as Node)) closeButtonRef.current?.focus();
    };

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("focusin", onFocusIn);
    document.body.classList.add("modal-open");

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("focusin", onFocusIn);
      document.body.classList.remove("modal-open");
      siblingState.forEach(({ element, inert, ariaHidden }) => {
        if (!inert) element.removeAttribute("inert");
        if (ariaHidden === null) element.removeAttribute("aria-hidden");
        else element.setAttribute("aria-hidden", ariaHidden);
      });
      previousFocus?.focus();
    };
  }, [closeWithReset, open]);

  if (!open) return null;

  return (
    <div className="modal-backdrop community-hub-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && closeWithReset()}>
      <section
        ref={dialogRef}
        tabIndex={-1}
        className="community-hub-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="community-hub-title"
        aria-describedby="community-hub-description"
      >
        <header className="community-hub-header">
          <div>
            <span className="eyebrow">COMMUNITY HUB · LATAM / PH / TH / IN</span>
            <h2 id="community-hub-title">{l("连接你的地区社群", "Connect with your regional community", "Conecta con tu comunidad regional", "Conecte-se à sua comunidade regional")}</h2>
            <p id="community-hub-description">{l("选择地区，扫码加入公开咨询群，并快速了解申请进度、常见问题与大使奖励。", "Choose your region, scan to join the public help community, and quickly find application status, answers, and ambassador rewards.", "Elige tu región, escanea para unirte a la comunidad pública de ayuda y consulta el estado, las respuestas y las recompensas.", "Escolha sua região, escaneie para entrar na comunidade pública de suporte e consulte status, respostas e recompensas.")}</p>
          </div>
          <LanguageSwitcher language={language} onChange={onLanguageChange} className="modal-language-switcher" />
          <button ref={closeButtonRef} type="button" className="icon-button" onClick={closeWithReset} aria-label={l("关闭社群窗口", "Close community hub", "Cerrar centro de comunidad", "Fechar central da comunidade")}>×</button>
        </header>

        <div className="community-hub-scroll">
          <div className="community-hub-selector">
            <div className="community-hub-selector-copy">
              <span>{l("选择地区", "CHOOSE A REGION", "ELIGE UNA REGIÓN", "ESCOLHA UMA REGIÃO")}</span>
              <strong>{l("找到与你语言和市场对应的社群", "Find the community for your language and market", "Encuentra la comunidad de tu idioma y mercado", "Encontre a comunidade do seu idioma e mercado")}</strong>
            </div>
            <div className="community-hub-region-tabs" role="group" aria-label={l("选择公开咨询社群地区", "Choose a public help community region", "Elige la región de la comunidad pública de ayuda", "Escolha a região da comunidade pública de suporte") }>
              {regions.map((region) => (
                <button
                  type="button"
                  key={region.name}
                  className={region.name === activeRegion.name ? "is-active" : ""}
                  aria-pressed={region.name === activeRegion.name}
                  onClick={() => onRegionChange(region.name)}
                >
                  <span>{region.accent}</span>
                  <span className="community-hub-region-copy"><strong>{l(region.name, region.nameEn, region.nameEs, region.namePt)}</strong><small>{language === "zh" ? toTraditionalChinese(supportRegionLanguages[region.name]) : region.note}</small></span>
                  <b>{region.code}</b>
                </button>
              ))}
            </div>
          </div>

          <div className="community-hub-grid">
            <article className="community-hub-community-card">
              <div className="community-hub-card-kicker"><span>01</span>{l("地区公开社群", "PUBLIC REGIONAL COMMUNITY", "COMUNIDAD REGIONAL PÚBLICA", "COMUNIDADE REGIONAL PÚBLICA")}</div>
              <div className="community-hub-community-heading">
                <div><span>{activeRegion.code}</span><small>{activeRegionLanguages}</small></div>
                <h3>{l(`${activeRegionName} Telegram 社群`, `${activeRegionName} Telegram community`, `Comunidad de Telegram de ${activeRegionName}`, `Comunidade do Telegram de ${activeRegionName}`)}</h3>
                <p>{l("扫码或点击按钮加入。关于报名流程、审核阶段、活动规则和大使成长的问题，都可以在群内咨询。", "Scan or use the button to join. Ask about applications, review stages, program rules, and ambassador growth.", "Escanea o utiliza el botón para unirte. Consulta sobre solicitudes, revisión, reglas y crecimiento como embajador.", "Escaneie ou use o botão para entrar. Tire dúvidas sobre candidatura, análise, regras e crescimento como embaixador.")}</p>
              </div>
              <div className="community-hub-join">
                <a
                  className="community-hub-qr"
                  href={activeCommunity.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  referrerPolicy="no-referrer"
                  aria-label={l(`扫码加入${activeRegionName} Telegram 公开社群，在新标签页打开`, `Scan to join the public ${activeRegionName} Telegram community in a new tab`, `Escanea para unirte a la comunidad pública de Telegram de ${activeRegionName} en una pestaña nueva`, `Escaneie para entrar na comunidade pública do Telegram de ${activeRegionName} em uma nova guia`)}
                >
                  <img src={publicAssetUrl(activeCommunity.qrImage)} width="184" height="184" alt={l(`${activeRegionName} Telegram 公开社群二维码`, `QR code for the public ${activeRegionName} Telegram community`, `Código QR de la comunidad pública de Telegram de ${activeRegionName}`, `QR Code da comunidade pública do Telegram de ${activeRegionName}`)} />
                  <span>{l("扫描加入", "SCAN TO JOIN", "ESCANEA PARA UNIRTE", "ESCANEIE PARA ENTRAR")}</span>
                </a>
                <div className="community-hub-join-copy">
                  <span role="status" aria-live="polite" aria-atomic="true">{l("当前选择", "CURRENT REGION", "REGIÓN ACTUAL", "REGIÃO ATUAL")} · {activeRegion.code}</span>
                  <strong>{activeRegionName}</strong>
                  <small>{activeCommunity.url}</small>
                  <a href={activeCommunity.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" aria-label={l(`加入${activeRegionName} Telegram 公开社群，在新标签页打开`, `Join the public ${activeRegionName} Telegram community in a new tab`, `Únete a la comunidad pública de Telegram de ${activeRegionName} en una pestaña nueva`, `Entre na comunidade pública do Telegram de ${activeRegionName} em uma nova guia`)}>{l("加入 Telegram 社群", "Join Telegram community", "Unirse a la comunidad de Telegram", "Entrar na comunidade do Telegram")} <span aria-hidden="true">↗</span></a>
                </div>
              </div>
              <p className="community-hub-safety"><b>!</b>{l("这是公开咨询群。请勿在群内发送 UID、Email、密码、验证码、API Key、ApiSecret 或申请资料。", "This is a public help group. Never post your UID, email, password, verification code, API key, API secret, or application details.", "Este es un grupo público de ayuda. No publiques UID, correo, contraseña, códigos, claves API, secretos API ni datos de tu solicitud.", "Este é um grupo público de suporte. Não publique UID, e-mail, senha, códigos, chave API, segredo API ou dados da candidatura.")}</p>
            </article>

            <div className="community-hub-tools">
              <article className="community-hub-tool is-status">
                <div className="community-hub-card-kicker"><span>02</span>{l("申请进度", "APPLICATION STATUS", "ESTADO DE LA SOLICITUD", "STATUS DA CANDIDATURA")}</div>
                <h3>{l("审核结果由官方渠道通知", "Review updates use official channels", "Las novedades llegan por canales oficiales", "As atualizações chegam por canais oficiais")}</h3>
                <p>{l("审核结果将通过报名 Email 或首选联系方式发送。公开页面不提供登录或个人进度查询。", "Review updates will arrive by application email or preferred contact. This public page does not provide sign-in or personal status lookup.", "Las novedades llegarán por correo o por el contacto preferido. Esta página pública no ofrece acceso ni consulta personal del estado.", "As atualizações chegarão por e-mail ou pelo contato preferido. Esta página pública não oferece login nem consulta pessoal de status.")}</p>
                <p className="community-hub-status-policy" role="note">{l("可在地区公开社群咨询一般流程；请勿发送 UID、Email 或申请详情。", "Use the regional public group for general process questions only; never share a UID, email, or application details.", "Usa el grupo público regional solo para dudas generales; no compartas UID, correo ni datos de la solicitud.", "Use o grupo público regional apenas para dúvidas gerais; nunca compartilhe UID, e-mail ou dados da candidatura.")}</p>
              </article>

              <article className="community-hub-tool is-reward">
                <div className="community-hub-card-kicker"><span>03</span>{l("大使奖励", "AMBASSADOR REWARDS", "RECOMPENSAS", "RECOMPENSAS")}</div>
                <div className="community-hub-reward"><strong>10</strong><span>USDT<small>{l("每位符合条件的新用户", "per qualified new user", "por nuevo usuario cualificado", "por novo usuário qualificado")}</small></span></div>
                <button type="button" className="community-hub-tool-action" onClick={() => navigateWithReset("reward")}>{l("了解奖励条件", "Explore reward criteria", "Consultar condiciones", "Ver critérios da recompensa")} <span aria-hidden="true">→</span></button>
              </article>

              <article className="community-hub-tool is-help">
                <div className="community-hub-card-kicker"><span>04</span>{l("快速答疑", "QUICK ANSWERS", "RESPUESTAS RÁPIDAS", "RESPOSTAS RÁPIDAS")}</div>
                <h3>{l("报名、审核、地区与规则", "Applications, reviews, regions, and rules", "Solicitudes, revisión, regiones y reglas", "Candidatura, análise, regiões e regras")}</h3>
                <p>{l("先查看 15 个常见问题；仍有疑问，再进入你所在地区的公开社群。", "Start with 15 common questions, then ask your regional public community if you still need help.", "Consulta primero 15 preguntas frecuentes y después pregunta en tu comunidad regional si necesitas ayuda.", "Consulte primeiro 15 perguntas frequentes e depois pergunte na comunidade regional se precisar de ajuda.")}</p>
                <button type="button" className="community-hub-tool-action" onClick={() => navigateWithReset("faq")}>{l("查看常见问题", "Read common questions", "Ver preguntas frecuentes", "Ver perguntas frequentes")} <span aria-hidden="true">→</span></button>
              </article>
            </div>
          </div>

          <div className="community-hub-footer">
            <div><span>✓</span><p><strong>{l("准备好开始了吗？", "Ready to get started?", "¿Listo para empezar?", "Pronto para começar?")}</strong>{l("提交申请后，我们会通过你填写的联系方式同步审核结果。", "After you apply, review updates will be sent through the contact details you provide.", "Tras enviar la solicitud, recibirás las novedades mediante los datos de contacto indicados.", "Após enviar a candidatura, você receberá as atualizações pelo contato informado.")}</p></div>
            <button type="button" className="button primary" onClick={applyWithReset}>{l("立即提交申请", "Apply now", "Solicitar ahora", "Candidatar-se agora")} <span aria-hidden="true">↗</span></button>
          </div>
        </div>
      </section>
    </div>
  );
}

function ApplicationModal({ open, onClose, initialMarket, language, onLanguageChange }: { open: boolean; onClose: () => void; initialMarket: RegionName; language: SiteLanguage; onLanguageChange: (language: SiteLanguage) => void }) {
  const l = (zh: string, english: string, spanish: string, portuguese: string) => localeText(language, zh, english, spanish, portuguese);
  const [step, setStep] = useState(1);
  const [data, setData] = useState<Application>(() => initialApplicationForMarket(initialMarket));
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const dialogRef = useRef<HTMLElement>(null);
  const changeModalLanguage = (next: SiteLanguage) => {
    setSubmitError("");
    onLanguageChange(next);
  };

  const resetAndClose = useCallback(() => {
    setStep(1);
    setData(initialApplicationForMarket(initialMarket));
    setSubmitting(false);
    setSubmitError("");
    onClose();
  }, [initialMarket, onClose]);

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") resetAndClose();
      if (event.key === "Tab" && dialogRef.current) {
        const focusable = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            "button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])",
          ),
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKeyDown);
    document.body.classList.add("modal-open");
    dialogRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.classList.remove("modal-open");
      previousFocus?.focus();
    };
  }, [open, resetAndClose]);

  const toggleList = (field: "methods" | "channels", value: string) => {
    setData((current) => ({
      ...current,
      [field]: current[field].includes(value)
        ? current[field].filter((item) => item !== value)
        : [...current[field], value],
    }));
  };

  const uidValid = /^\d{9}$/.test(data.uid.trim());
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email.trim());
  const firstStepReady = Boolean(
    data.fullName.trim() && uidValid && emailValid && data.market && data.city.trim()
    && data.language.trim() && data.contactMethod && data.contact.trim()
    && (data.market !== "拉丁美洲" || data.latamCountry.trim()),
  );
  const referralReady = data.accountType !== "我是普通用户" || data.referralAcknowledged;
  const submitReady = Boolean(
    data.methods.length > 0 && data.channels.length > 0 && referralReady
    && data.privacyConsent && data.ruleConsent,
  );

  const submitApplication = async () => {
    if (!submitReady || submitting) return;
    setSubmitting(true);
    setSubmitError("");
    try {
      const response = await submitPublicApplication(data);
      const result = await response.json() as { accepted?: boolean; error?: string };
      if (!response.ok || result.accepted !== true) throw new Error(l("申请提交失败，请检查资料后重试", "Unable to submit your application. Check your information and try again.", "No se pudo enviar tu solicitud. Revisa la información e inténtalo de nuevo.", "Não foi possível enviar sua candidatura. Confira as informações e tente novamente."));
      setStep(3);
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : l("申请提交失败，请稍后重试", "Unable to submit. Please try again shortly.", "No se pudo enviar. Inténtalo de nuevo en unos minutos.", "Não foi possível enviar. Tente novamente em instantes."));
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && resetAndClose()}>
      <section ref={dialogRef} tabIndex={-1} className="apply-modal campaign-apply-modal" role="dialog" aria-modal="true" aria-labelledby="apply-title">
        <aside className="modal-rail campaign-modal-rail" aria-hidden="true">
          <div className="rail-brand"><span className="rail-dot" /> {l("BITUNIX 官方", "BITUNIX OFFICIAL", "BITUNIX OFICIAL", "BITUNIX OFICIAL")}</div>
          <div className="rail-code">{l("大使 / 2026", "AMBASSADOR / 2026", "EMBAJADOR / 2026", "EMBAIXADOR / 2026")}</div>
          <div className="rail-orbit"><span /><span /><span /></div>
          <div className="rail-offer">
            <span>{l("每位合格用户", "PER QUALIFIED USER", "POR USUARIO CUALIFICADO", "POR USUÁRIO QUALIFICADO")}</span>
            <strong>10</strong>
            <b>USDT</b>
            <div><i>✓</i> {l("注册", "Register", "Registro", "Cadastro")} <i>✓</i> {l("100U入金", "100U deposit", "Depósito de 100U", "Depósito de 100U")} <i>✓</i> {l("有效交易", "Qualified trade", "Operación válida", "Negociação válida")}</div>
          </div>
          <div className="rail-foot">LATAM · PH · TH · IN</div>
        </aside>

        <div className="modal-main">
          <header className="modal-header">
            <div>
              <div className="eyebrow">{l("加入大使计划", "JOIN THE PROGRAM", "ÚNETE AL PROGRAMA", "PARTICIPE DO PROGRAMA")}</div>
              <h2 id="apply-title">{step === 3 ? l("申请已提交", "Application submitted", "Solicitud enviada", "Candidatura enviada") : l("申请成为 Bitunix 大使", "Apply to become a Bitunix Ambassador", "Solicita ser Embajador Bitunix", "Candidate-se a Embaixador Bitunix")}</h2>
            </div>
            <LanguageSwitcher language={language} onChange={changeModalLanguage} className="modal-language-switcher" />
            <button className="icon-button" onClick={resetAndClose} aria-label={l("关闭报名窗口", "Close application", "Cerrar solicitud", "Fechar candidatura")}>×</button>
          </header>

          {step < 3 && (
            <div className="stepper campaign-stepper" aria-label={l("报名进度，第" + step + "步，共2步", `Application step ${step} of 2`, `Paso ${step} de 2 de la solicitud`, `Etapa ${step} de 2 da candidatura`)}>
              {[1, 2].map((item) => (
                <div key={item} className={"step-item " + (item <= step ? "is-active" : "")}>
                  <span>{item < step ? "✓" : "0" + item}</span><div />
                </div>
              ))}
              <small>{step === 1 ? l("基本资料", "Basic details", "Datos básicos", "Dados básicos") : l("大使计划", "Your ambassador profile", "Tu perfil de embajador", "Seu perfil de embaixador")}</small>
            </div>
          )}

          {step === 1 && (
            <div className="form-stage">
              <div className="stage-heading">
                <span>{l("第 01 步 / 关于你", "STEP 01 / ABOUT YOU", "PASO 01 / SOBRE TI", "ETAPA 01 / SOBRE VOCÊ")}</span>
                <h3>{l("从这里，开启你的大使旅程", "Start your ambassador journey here", "Comienza aquí tu camino como embajador", "Comece aqui sua jornada como embaixador")}</h3>
                <p>{l("填写真实资料，帮助我们为你匹配对应市场的活动支持。", "Share accurate details so we can match you with the right market support.", "Comparte datos correctos para que podamos ofrecerte el apoyo adecuado en tu mercado.", "Informe dados corretos para receber o suporte adequado ao seu mercado.")}</p>
              </div>

              <div className="form-grid">
                <label>
                  <span>{l("姓名 *", "Full name *", "Nombre completo *", "Nome completo *")}</span>
                  <input autoComplete="name" value={data.fullName} onChange={(event) => setData({ ...data, fullName: event.target.value })} placeholder={l("请输入真实姓名", "Enter your full name", "Introduce tu nombre completo", "Digite seu nome completo")} />
                </label>
                <label className="field-wide">
                  <span>Bitunix UID *</span>
                  <input inputMode="numeric" value={data.uid} onChange={(event) => setData({ ...data, uid: event.target.value.replace(/\D/g, "") })} placeholder={l("请输入9位数字UID", "Enter your 9-digit UID", "Introduce tu UID de 9 dígitos", "Digite seu UID de 9 dígitos")} aria-invalid={Boolean(data.uid) && !uidValid} />
                  <small className={data.uid && !uidValid ? "field-error" : ""}>{data.uid && !uidValid ? l("Bitunix UID 必须是9位数字", "Bitunix UID must contain exactly 9 digits", "El UID de Bitunix debe tener exactamente 9 dígitos", "O UID Bitunix deve ter exatamente 9 dígitos") : l("我们不会通过本活动索取密码、验证码、API Key或KYC图片。", "We will never ask for your password, verification code, API key, or KYC images in this application.", "Nunca solicitaremos tu contraseña, código de verificación, clave API ni imágenes KYC en esta solicitud.", "Nunca solicitaremos sua senha, código de verificação, chave API ou imagens KYC nesta candidatura.")}</small>
                </label>
                <label>
                  <span>{l("申请市场 *", "Market *", "Mercado *", "Mercado *")}</span>
                  <select value={data.market} onChange={(event) => { const market = event.target.value as RegionName; setData({ ...data, market, language: marketLanguages[market], latamCountry: market === "拉丁美洲" ? data.latamCountry : "" }); }}>
                    {regions.map((region) => <option value={region.name} key={region.code}>{l(region.name, region.nameEn, region.nameEs, region.namePt)}</option>)}
                  </select>
                </label>
                {data.market === "拉丁美洲" && (
                  <label><span>{l("所在国家 *", "Country *", "País *", "País *")}</span><select value={data.latamCountry} onChange={(event) => setData({ ...data, latamCountry: event.target.value })}><option value="" disabled>{l("请选择国家", "Choose a country", "Elige un país", "Escolha um país")}</option>{latamCountries.map((country) => <option value={country} key={country}>{country}</option>)}</select></label>
                )}
                <label><span>{l("所在城市 *", "City *", "Ciudad *", "Cidade *")}</span><input value={data.city} onChange={(event) => setData({ ...data, city: event.target.value })} placeholder={data.market === "菲律宾" ? l("例如：Manila", "e.g. Manila", "p. ej., Manila", "ex.: Manila") : l("请输入城市", "Enter your city", "Introduce tu ciudad", "Digite sua cidade")} /></label>
                <label><span>{l("常用语言 *", "Languages *", "Idiomas *", "Idiomas *")}</span><input value={data.language} onChange={(event) => setData({ ...data, language: event.target.value })} /></label>
                <label>
                  <span>Email *</span>
                  <input type="email" autoComplete="email" value={data.email} onChange={(event) => setData({ ...data, email: event.target.value })} placeholder="name@example.com" aria-invalid={Boolean(data.email) && !emailValid} />
                  {data.email && !emailValid && <small className="field-error">{l("请输入有效的 Email 地址", "Enter a valid email address", "Introduce un correo electrónico válido", "Digite um e-mail válido")}</small>}
                </label>
                <label>
                  <span>{l("首选联系方式 *", "Preferred contact method *", "Método de contacto preferido *", "Método de contato preferido *")}</span>
                  <select value={data.contactMethod} onChange={(event) => setData({ ...data, contactMethod: event.target.value as Application["contactMethod"] })}>
                    <option value="" disabled>{l("请选择联系方式", "Choose a contact method", "Elige un método de contacto", "Escolha um método de contato")}</option>
                    {contactMethods.map((method) => <option key={method}>{method}</option>)}
                  </select>
                </label>
                <label><span>{data.contactMethod || l("联系", "Contact", "Contacto", "Contato")} {l("账号 *", "account *", "*", "*")}</span><input value={data.contact} onChange={(event) => setData({ ...data, contact: event.target.value })} placeholder={l("请输入联系账号", "Enter your contact handle", "Introduce tu usuario de contacto", "Digite seu usuário de contato")} /></label>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="form-stage">
              <div className="stage-heading">
                <span>{l("第 02 步 / 你的影响力", "STEP 02 / YOUR INFLUENCE", "PASO 02 / TU INFLUENCIA", "ETAPA 02 / SUA INFLUÊNCIA")}</span>
                <h3>{l("你准备怎样连接更多人？", "How will you connect with more people?", "¿Cómo conectarás con más personas?", "Como você vai se conectar com mais pessoas?")}</h3>
                <p>{l("没有标准答案。告诉我们你最擅长的方式，以及目前的账号情况。", "There is no single right answer. Tell us how you communicate best and where your audience is today.", "No hay una única respuesta correcta. Cuéntanos cómo te comunicas mejor y dónde está hoy tu audiencia.", "Não existe uma única resposta certa. Conte como você se comunica melhor e onde está seu público hoje.")}</p>
              </div>

              <fieldset className="choice-group">
                <legend>{l("你目前的账号身份 *", "Which best describes you? *", "¿Qué opción te describe mejor? *", "Qual opção descreve você melhor? *")}</legend>
                <div className="account-choice-grid">
                  {accountTypes.map((item) => (
                    <button key={item} type="button" className={"account-choice " + (data.accountType === item ? "is-active" : "")} onClick={() => setData({ ...data, accountType: item })} aria-pressed={data.accountType === item}>
                      <span>{data.accountType === item ? "✓" : "○"}</span><strong>{language === "zh" ? toTraditionalChinese(item) : language === "es" ? accountLabelsEs[item] : language === "pt" ? accountLabelsPt[item] : accountLabelsEn[item]}</strong><small>{language === "zh" ? toTraditionalChinese(accountGuidance[item]) : language === "es" ? accountGuidanceEs[item] : language === "pt" ? accountGuidancePt[item] : accountGuidanceEn[item]}</small>
                    </button>
                  ))}
                </div>
              </fieldset>

              <fieldset className="choice-group">
                <legend>{l("你准备采用的方式（可多选）", "How do you plan to reach people? (Select all that apply)", "¿Cómo planeas llegar a más personas? (Selecciona todas las opciones aplicables)", "Como pretende alcançar mais pessoas? (Selecione todas as opções aplicáveis)")}</legend>
                <div className="choice-row">
                  {["线上社群", "一对一邀请", "内容分享", "Zoom分享会", "线下活动意向"].map((item) => <ToggleChip key={item} label={language === "zh" ? toTraditionalChinese(item) : ({ "线上社群": l("线上社群", "Online community", "Comunidad en línea", "Comunidade online"), "一对一邀请": l("一对一邀请", "One-to-one outreach", "Contacto individual", "Contato individual"), "内容分享": l("内容分享", "Content", "Contenido", "Conteúdo"), "Zoom分享会": l("Zoom分享会", "Zoom sessions", "Sesiones por Zoom", "Sessões pelo Zoom"), "线下活动意向": l("线下活动意向", "Offline events", "Eventos presenciales", "Eventos presenciais") } as Record<string, string>)[item]} active={data.methods.includes(item)} onClick={() => toggleList("methods", item)} />)}
                </div>
              </fieldset>

              <fieldset className="choice-group">
                <legend>{l("主要渠道（可多选）", "Main channels (Select all that apply)", "Canales principales (selecciona todos los aplicables)", "Principais canais (selecione todos os aplicáveis)")}</legend>
                <div className="choice-row compact">
                  {["Telegram", "WhatsApp", "LINE", "Facebook", "TikTok", "YouTube", "X", "本地社群"].map((item) => <ToggleChip key={item} label={item === "本地社群" ? l("本地社群", "Local community", "Comunidad local", "Comunidade local") : item} active={data.channels.includes(item)} onClick={() => toggleList("channels", item)} />)}
                </div>
              </fieldset>

              <div className="form-grid">
                <label><span>{l("当前社群或账号规模", "Current community or audience size", "Tamaño actual de la comunidad o audiencia", "Tamanho atual da comunidade ou audiência")}</span><select value={data.communitySize} onChange={(event) => setData({ ...data, communitySize: event.target.value })}><option value="尚未建立">{l("尚未建立", "Not established yet", "Aún no establecida", "Ainda não estabelecida")}</option><option value="1–100人">{l("1–100人", "1–100 people", "1–100 personas", "1–100 pessoas")}</option><option value="101–500人">{l("101–500人", "101–500 people", "101–500 personas", "101–500 pessoas")}</option><option value="501–2,000人">{l("501–2,000人", "501–2,000 people", "501–2.000 personas", "501–2.000 pessoas")}</option><option value="2,000人以上">{l("2,000人以上", "More than 2,000", "Más de 2.000", "Mais de 2.000")}</option></select></label>
                <label><span>{l("预计每月可邀请人数", "Estimated monthly invitations", "Invitaciones mensuales estimadas", "Convites mensais estimados")}</span><select value={data.monthlyInvites} onChange={(event) => setData({ ...data, monthlyInvites: event.target.value })}><option value="1–10人">{l("1–10人", "1–10 people", "1–10 personas", "1–10 pessoas")}</option><option value="11–30人">{l("11–30人", "11–30 people", "11–30 personas", "11–30 pessoas")}</option><option value="31–100人">{l("31–100人", "31–100 people", "31–100 personas", "31–100 pessoas")}</option><option value="100人以上">{l("100人以上", "More than 100", "Más de 100", "Mais de 100")}</option></select></label>
                <label className="field-wide"><span>{l("用几句话介绍你自己（选填）", "Tell us about yourself (optional)", "Cuéntanos sobre ti (opcional)", "Conte um pouco sobre você (opcional)")}</span><textarea value={data.introduction} onChange={(event) => setData({ ...data, introduction: event.target.value })} maxLength={300} placeholder={l("例如：我运营一个本地Telegram交易社群，希望通过内容和线上分享会帮助更多新用户了解Bitunix。", "For example: I run a local Telegram trading community and want to help new users discover Bitunix through content and online sessions.", "Por ejemplo: administro una comunidad local de trading en Telegram y quiero ayudar a nuevos usuarios a conocer Bitunix mediante contenido y sesiones en línea.", "Por exemplo: administro uma comunidade local de trading no Telegram e quero ajudar novos usuários a conhecer a Bitunix por meio de conteúdo e sessões online.")} /><small>{data.introduction.length}/300</small></label>
              </div>

              {data.accountType === "我是普通用户" && (
                <div className="referral-alert">
                  <div><b>!</b><span><strong>{l("请确认Referral权益变化", "Please confirm the referral benefit change", "Confirma el cambio en el beneficio de referido", "Confirme a alteração no benefício de indicação")}</strong><small>{l("开通0%大使邀请权限后，官网默认20% Referral权益可能不再适用。", "After 0% ambassador referral access is enabled, the website's default 20% referral benefit may no longer apply.", "Tras activar el acceso de referido de embajador al 0 %, el beneficio predeterminado del 20 % del sitio web puede dejar de aplicarse.", "Após ativar o acesso de indicação de embaixador a 0%, o benefício padrão de 20% do site pode deixar de se aplicar.")}</small></span></div>
                  <label><span>{l("你的选择", "Your preference", "Tu preferencia", "Sua preferência")}</span><select value={data.referralPreference} onChange={(event) => setData({ ...data, referralPreference: event.target.value })}><option value="我已了解并可接受">{l("我已了解并可接受", "I understand and accept", "Entiendo y acepto", "Entendo e aceito")}</option><option value="开通前请先联系我">{l("开通前请先联系我", "Contact me before activation", "Contactadme antes de la activación", "Entre em contato comigo antes da ativação")}</option></select></label>
                  <label className={"consent-box compact " + (data.referralAcknowledged ? "is-checked" : "")}><input type="checkbox" checked={data.referralAcknowledged} onChange={(event) => setData({ ...data, referralAcknowledged: event.target.checked })} /><span className="consent-check">{data.referralAcknowledged ? "✓" : ""}</span><span>{l("我已阅读并理解上述说明，提交申请不会立即修改我的账号。", "I have read and understood this notice. Submitting an application will not immediately change my account.", "He leído y comprendido este aviso. Enviar la solicitud no modificará mi cuenta de inmediato.", "Li e compreendi este aviso. Enviar a candidatura não alterará minha conta imediatamente.")}</span></label>
                </div>
              )}

              <div className="check-stack">
                <label className={"consent-box compact " + (data.privacyConsent ? "is-checked" : "")}><input type="checkbox" checked={data.privacyConsent} onChange={(event) => setData({ ...data, privacyConsent: event.target.checked })} /><span className="consent-check">{data.privacyConsent ? "✓" : ""}</span><span>{l("我同意Bitunix按照隐私说明处理本次申请所需的UID、联系方式，并自动记录提交IP及推断地区，用于安全、反滥用和申请国家校验。", "I agree that Bitunix may process the UID and contact details required for this application and automatically record my submission IP and inferred region for security, abuse prevention, and country verification.", "Acepto que Bitunix procese el UID y los datos de contacto necesarios para esta solicitud, y que registre automáticamente la IP de envío y la región inferida para fines de seguridad, prevención de abusos y verificación del país.", "Concordo que a Bitunix processe o UID e os dados de contato necessários para esta candidatura e registre automaticamente o IP de envio e a região inferida para fins de segurança, prevenção de abusos e verificação do país.")}</span></label>
                <label className={"consent-box compact " + (data.ruleConsent ? "is-checked" : "")}><input type="checkbox" checked={data.ruleConsent} onChange={(event) => setData({ ...data, ruleConsent: event.target.checked })} /><span className="consent-check">{data.ruleConsent ? "✓" : ""}</span><span>{l("我已阅读活动规则，并确认不会通过自邀、关联账号、循环资金或异常交易获取奖励。", "I have read the program rules and will not use self-referrals, related accounts, circular funds, or abnormal trading to obtain rewards.", "He leído las reglas y no utilizaré autorreferidos, cuentas relacionadas, fondos circulares ni operaciones anómalas para obtener recompensas.", "Li as regras e não usarei autoindicações, contas relacionadas, fundos circulares ou negociações anormais para obter recompensas.")}</span></label>
              </div>
              <p className="form-disclaimer">{l("申请需经过资格审核；提交申请不代表已经获批或产生奖励。", "Applications are subject to eligibility review. Submission does not mean approval or create a reward entitlement.", "Las solicitudes están sujetas a revisión de elegibilidad. Enviar una solicitud no implica aprobación ni derecho a recompensa.", "As candidaturas estão sujeitas à análise de elegibilidade. O envio não implica aprovação nem direito a recompensa.")}</p>
              {submitError && <p className="form-submit-error" role="alert">{submitError}</p>}
            </div>
          )}

          {step === 3 && (
            <div className="success-stage campaign-success">
              <div className="success-signal"><span>✓</span></div>
              <div className="eyebrow">{l("申请已收到", "APPLICATION RECEIVED", "SOLICITUD RECIBIDA", "CANDIDATURA RECEBIDA")}</div>
              <h3>{l("谢谢你愿意成为连接的一部分", "Thank you for becoming part of the connection", "Gracias por formar parte de esta conexión", "Obrigado por fazer parte desta conexão")}</h3>
              <p>{l("申请已安全写入审核系统。审核结果、邀请方式和审核通过后的大使支持资源，将通过 Email 或你填写的首选联系方式发送。", "Your application has been securely submitted for review. We will send the result, referral setup, and approved-ambassador resources by email or your preferred contact method.", "Tu solicitud se envió de forma segura. Recibirás el resultado, la configuración de referidos y los recursos para embajadores aprobados por correo o por tu método de contacto preferido.", "Sua candidatura foi enviada com segurança. Você receberá o resultado, a configuração de indicações e os recursos para embaixadores aprovados por e-mail ou pelo contato escolhido.")}</p>

              <div className="application-summary">
                <div><span>{l("申请状态", "Application status", "Estado de la solicitud", "Status da candidatura")}</span><strong>{l("已提交", "Submitted", "Enviada", "Enviada")}</strong></div>
                <div><span>{l("申请市场", "Market", "Mercado", "Mercado")}</span><strong>{data.market === "拉丁美洲" ? `${data.latamCountry} · LATAM` : (() => { const region = regions.find((item) => item.name === data.market); return region ? l(region.name, region.nameEn, region.nameEs, region.namePt) : data.market; })()}</strong></div>
                <div><span>{l("账号身份", "Profile", "Perfil", "Perfil")}</span><strong>{language === "zh" ? toTraditionalChinese(data.accountType) : language === "es" ? accountLabelsEs[data.accountType] : language === "pt" ? accountLabelsPt[data.accountType] : accountLabelsEn[data.accountType]}</strong></div>
                <div><span>{l("通知方式", "Notification", "Notificación", "Notificação")}</span><strong>Email · {data.contactMethod}</strong></div>
              </div>

              <div className="success-next">
                <div><span>01</span><strong>{l("资格审核", "Eligibility review", "Revisión de elegibilidad", "Análise de elegibilidade")}</strong></div><i>→</i>
                <div><span>02</span><strong>{l("收到邀请方式", "Receive referral access", "Recibir acceso de referido", "Receber acesso de indicação")}</strong></div><i>→</i>
                <div><span>03</span><strong>{l("获得大使支持资源", "Receive ambassador resources", "Recibir recursos de embajador", "Receber recursos de embaixador")}</strong></div>
              </div>

              <p className="demo-only-note">{l("审核结果将通过报名 Email 或首选联系方式发送。公开活动页不提供登录或个人进度查询，也不会保存 UID 或申请记录。", "Review updates will arrive by application email or preferred contact. The public campaign page does not provide sign-in or personal status lookup, and it does not store your UID or application record.", "Las novedades llegarán por correo o por el contacto preferido. La página pública no ofrece acceso ni consulta personal del estado, y no guarda tu UID ni los datos de la solicitud.", "As atualizações chegarão por e-mail ou pelo contato preferido. A página pública não oferece login nem consulta pessoal de status e não armazena seu UID nem os dados da candidatura.")}</p>
              <div className="success-actions"><button className="button primary" onClick={resetAndClose}>{l("完成", "Done", "Listo", "Concluir")}</button></div>
            </div>
          )}

          {step < 3 && (
            <footer className="modal-footer">
              <button className="text-button" onClick={() => step === 1 ? resetAndClose() : setStep(1)}>{step === 1 ? l("稍后再说", "Maybe later", "Quizá más tarde", "Talvez mais tarde") : l("← 返回", "← Back", "← Volver", "← Voltar")}</button>
              {step === 1 ? <button className="button primary" disabled={!firstStepReady} onClick={() => setStep(2)}>{l("继续", "Continue", "Continuar", "Continuar")} <span>→</span></button> : <button className="button primary" disabled={!submitReady || submitting} onClick={submitApplication}>{submitting ? l("正在提交…", "Submitting…", "Enviando…", "Enviando…") : l("提交申请", "Submit application", "Enviar solicitud", "Enviar candidatura")} <span>↗</span></button>}
            </footer>
          )}
        </div>
      </section>
    </div>
  );
}

export default function Home() {
  const { language, setLanguage } = useSiteLanguage();
  const l = (zh: string, english: string, spanish: string, portuguese: string) => localeText(language, zh, english, spanish, portuguese);
  const [modalOpen, setModalOpen] = useState(false);
  const [communityModalOpen, setCommunityModalOpen] = useState(false);
  const [toast, setToast] = useState("");
  const [selectedRegion, setSelectedRegion] = useState<RegionName>("菲律宾");
  const [heroRegion, setHeroRegion] = useState<RegionName | null>(null);
  const [returningGlobal, setReturningGlobal] = useState(false);
  const activeSupportRegion = regions.find((region) => region.name === selectedRegion) ?? regions[1];
  const activeTelegramCommunity = telegramCommunities[selectedRegion];
  const activeSupportRegionName = l(activeSupportRegion.name, activeSupportRegion.nameEn, activeSupportRegion.nameEs, activeSupportRegion.namePt);
  const returnTimerRef = useRef<number | null>(null);
  const closeModal = useCallback(() => setModalOpen(false), []);
  const closeCommunityModal = useCallback(() => setCommunityModalOpen(false), []);
  const openFreshApplication = useCallback(() => {
    setCommunityModalOpen(false);
    setModalOpen(true);
  }, []);
  const openApplicationFromCommunity = useCallback(() => {
    setCommunityModalOpen(false);
    window.setTimeout(() => setModalOpen(true), 0);
  }, []);
  const navigateFromCommunity = useCallback((sectionId: "faq" | "reward") => {
    setCommunityModalOpen(false);
    window.setTimeout(() => {
      const target = document.getElementById(sectionId === "reward" ? "reward-heading" : "faq-heading");
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 0);
  }, []);
  const changeLanguage = useCallback((next: SiteLanguage) => setLanguage(next), [setLanguage]);
  const activeHeroMarket = useMemo(() => {
    const market = heroRegion ? heroMarkets[heroRegion] : null;
    if (!market) return null;
    return {
      ...market,
      status: localeText(language, market.status, market.statusEn, market.statusEs, market.statusPt),
      countries: market.countries.map((country) => ({
        ...country,
        name: localeText(language, country.name, country.nameEn, country.nameEs, country.namePt),
      })),
    };
  }, [heroRegion, language]);
  const globeMarket = returningGlobal ? null : activeHeroMarket;

  useLayoutEffect(() => {
    if (window.location.hash) return;

    const previousRestoration = window.history.scrollRestoration;
    const previousScrollBehavior = document.documentElement.style.scrollBehavior;
    window.history.scrollRestoration = "manual";
    document.documentElement.style.scrollBehavior = "auto";
    window.scrollTo(0, 0);

    const frame = window.requestAnimationFrame(() => {
      window.scrollTo(0, 0);
      document.documentElement.style.scrollBehavior = previousScrollBehavior;
    });

    return () => {
      window.cancelAnimationFrame(frame);
      document.documentElement.style.scrollBehavior = previousScrollBehavior;
      window.history.scrollRestoration = previousRestoration;
    };
  }, []);

  const showMarket = useCallback((regionName: RegionName) => {
    if (returnTimerRef.current) window.clearTimeout(returnTimerRef.current);
    setReturningGlobal(false);
    setSelectedRegion(regionName);
    setHeroRegion(regionName);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const returnToGlobal = useCallback(() => {
    if (!heroRegion || returningGlobal) return;
    setReturningGlobal(true);
    returnTimerRef.current = window.setTimeout(() => {
      setHeroRegion(null);
      setReturningGlobal(false);
      returnTimerRef.current = null;
    }, 1320);
  }, [heroRegion, returningGlobal]);

  useEffect(() => () => {
    if (returnTimerRef.current) window.clearTimeout(returnTimerRef.current);
  }, []);

  const notify = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 2600);
  };

  return (
    <main id="top">
      <div className={"demo-toast " + (toast ? "is-visible" : "")} role="status" aria-live="polite">{toast}</div>
      <div className="site-noise" aria-hidden="true" />

      <header className="site-header">
        <Brand language={language} />
        <nav aria-label={l("主导航", "Main navigation", "Navegación principal", "Navegação principal")}>
          <a href="#story">{l("计划介绍", "Program", "Programa", "Programa")}</a><a href="#reward">{l("大使奖励", "Rewards", "Recompensas", "Recompensas")}</a><a href="#join">{l("如何参加", "How to join", "Cómo participar", "Como participar")}</a><a href="#support">{l("大使支持", "Support", "Soporte", "Suporte")}</a><a href="#rules">{l("活动规则", "Rules", "Reglas", "Regras")}</a>
        </nav>
        <div className="header-actions">
          <button className="header-cta" onClick={openFreshApplication}>{l("提交大使申请", "Apply now", "Solicitar ahora", "Candidatar-se agora")} <span>↗</span></button>
          <LanguageSwitcher language={language} onChange={changeLanguage} />
        </div>
      </header>

      <section className={`hero campaign-hero${activeHeroMarket ? ` is-market-focused region-${activeHeroMarket.code.toLowerCase()}` : ""}${returningGlobal ? " is-returning-global" : ""}`} aria-labelledby="hero-title">
        <div className="hero-image" aria-hidden="true" />
        <div className="hero-globe-stage" aria-hidden="true">
          <HeroGlobeCanvas market={globeMarket} />
        </div>
        <div className={`hero-region-switcher${activeHeroMarket ? " has-market-focus" : ""}`} aria-label={l("选择首期重点市场", "Select a launch market", "Selecciona un mercado inicial", "Selecione um mercado inicial")}>
          <div className="hero-region-switcher-head" aria-live="polite">
            <span>{activeHeroMarket ? `${l("重点市场", "MARKET FOCUS", "MERCADO DESTACADO", "MERCADO EM DESTAQUE")} · ${activeHeroMarket.code}` : l("选择市场", "SELECT MARKET", "SELECCIONA UN MERCADO", "SELECIONE UM MERCADO")}</span>
            <div>
              <strong>{activeHeroMarket ? (() => { const region = regions.find((item) => item.name === heroRegion); return region ? l(region.name, region.nameEn, region.nameEs, region.namePt) : heroRegion; })() : l("选择地区", "Select a region", "Selecciona una región", "Selecione uma região")}</strong>
              <small>{activeHeroMarket ? activeHeroMarket.status : l("首期四大市场", "Four launch markets", "Cuatro mercados iniciales", "Quatro mercados iniciais")}</small>
            </div>
          </div>
          <div className="region-track">{regions.map((region) => (
            <button
              type="button"
              className={`region-item${heroRegion === region.name ? " is-active" : ""}`}
              aria-pressed={heroRegion === region.name}
              onClick={() => showMarket(region.name)}
              key={region.code}
            >
              <i aria-hidden="true" /><strong>{l(region.name, region.nameEn, region.nameEs, region.namePt)}</strong><b>{region.code}</b>
            </button>
          ))}</div>
        </div>
        <div className="hero-grid" aria-hidden="true" />
        <div className="hero-content">
          <div className="official-seal"><b>✓</b><span><strong>{l("BITUNIX 官方", "BITUNIX OFFICIAL", "BITUNIX OFICIAL", "BITUNIX OFICIAL")}</strong> {l("全球大使计划", "Global Ambassador Program", "Programa Global de Embajadores", "Programa Global de Embaixadores")}</span></div>
          <div className="hero-badge"><span /> {l("首期市场", "FIRST WAVE", "PRIMERA FASE", "PRIMEIRA FASE")} · LATAM / PH / TH / IN</div>
          <h1 id="hero-title" className="hero-slogan"><span className="hero-slogan-line is-primary">{l("让影响力突破边界", "Let your influence", "Lleva tu influencia", "Leve sua influência")}</span><span className="hero-slogan-line is-accent">{l("让价值持续增长", "go beyond borders", "más allá de las fronteras", "além das fronteiras")}</span></h1>
          <p className="hero-intro">{l("加入 Bitunix 全球大使计划，用你的语言、内容与社群连接更多交易者。", "Join the Bitunix Global Ambassador Program and connect more traders through your voice, content, and community.", "Únete al Programa Global de Embajadores Bitunix y conecta con más traders a través de tu voz, contenido y comunidad.", "Participe do Programa Global de Embaixadores Bitunix e conecte mais traders por meio da sua voz, conteúdo e comunidade.")}<span>{language === "zh" ? <>每一次真實分享都在擴大你的行業影響力，每成功邀請 1 位符合條件的新用戶，即可獲得 <strong>10 USDT 大使獎勵</strong>，讓影響力與收益共同成長。</> : language === "es" ? <>Cada recomendación auténtica amplía tu influencia. Obtén una <strong>recompensa de 10 USDT</strong> por cada nuevo usuario cualificado.</> : language === "pt" ? <>Cada recomendação autêntica amplia sua influência. Receba uma <strong>recompensa de 10 USDT</strong> por cada novo usuário qualificado.</> : <>Every genuine recommendation expands your influence. Earn a <strong>10 USDT ambassador reward</strong> for each qualified new user and grow your impact alongside your rewards.</>}</span></p>
          <div className="hero-actions">
            <button className="button hero-primary" onClick={openFreshApplication}>{l("提交大使申请", "Apply now", "Solicitar ahora", "Candidatar-se agora")} <span>↗</span></button>
            <a className="button hero-secondary" href="#story">{l("了解大使计划", "Explore the program", "Conoce el programa", "Conheça o programa")} <span>↓</span></a>
            <div className="hero-community-slot">
              <button type="button" className="hero-community-launch" onClick={() => { setModalOpen(false); setCommunityModalOpen(true); }}>
                <span className="hero-community-icon" aria-hidden="true">▦</span>
                <span><strong>{l("加入社群 · 查看进度", "Community · Status", "Comunidad · Estado", "Comunidade · Status")}</strong><small>{l("扫码 / 答疑 / 奖励", "QR / Help / Rewards", "QR / Ayuda / Recompensas", "QR / Ajuda / Recompensas")}</small></span>
                <b aria-hidden="true">↗</b>
              </button>
            </div>
          </div>
          <div className="pilot-note"><span>{l("BITUNIX官方活动", "Official Bitunix program", "Programa oficial de Bitunix", "Programa oficial da Bitunix")}</span><i />{l("首期四大市场", "Four launch markets", "Cuatro mercados iniciales", "Quatro mercados iniciais")}<i />{l("申请需资格审核", "Eligibility review required", "Sujeto a revisión de elegibilidad", "Sujeito à análise de elegibilidade")}</div>
          <div className="hero-proof">
            <div><strong>10 USDT</strong><span>{l("每位合格新用户", "Per qualified new user", "Por cada nuevo usuario cualificado", "Por cada novo usuário qualificado")}</span></div>
            <div><strong>100 USDT</strong><span>{l("合格外部净入金", "Qualified external net deposit", "Depósito externo neto cualificado", "Depósito externo líquido qualificado")}</span></div>
            <div><strong>T+7</strong><span>{l("观察与资格审核", "Observation and review", "Observación y revisión", "Observação e análise")}</span></div>
          </div>
        </div>

        <div className="floating-pass ambassador-pass" aria-hidden="true">
          <div className="pass-glow" />
          <div className="pass-top"><span>{l("全球大使", "GLOBAL AMBASSADOR", "EMBAJADOR GLOBAL", "EMBAIXADOR GLOBAL")}</span><b>{l("开放申请", "APPLICATION OPEN", "SOLICITUD ABIERTA", "CANDIDATURAS ABERTAS")}</b></div>
          <div className="ambassador-pass-copy"><span>{l("你的影响力", "YOUR INFLUENCE", "TU INFLUENCIA", "SUA INFLUÊNCIA")}</span><strong>{l("有价值。", "HAS VALUE.", "TIENE VALOR.", "TEM VALOR.")}</strong></div>
          <div className="pass-reward-row"><b>10</b><span>USDT<br />{l("每位合格用户", "PER QUALIFIED USER", "POR USUARIO CUALIFICADO", "POR USUÁRIO QUALIFICADO")}</span></div>
          <div className="pass-bottom"><span>{l("本地声音", "LOCAL VOICE", "VOZ LOCAL", "VOZ LOCAL")}</span><span>{l("真实增长", "REAL GROWTH", "CRECIMIENTO REAL", "CRESCIMENTO REAL")}</span></div>
        </div>

        {activeHeroMarket && (
          <div className={`hero-market-focus is-${activeHeroMarket.code.toLowerCase()}`} aria-live="polite">
            <button className="market-focus-reset" type="button" onClick={returnToGlobal}>{l("返回全球视图", "Return to global view", "Volver a la vista global", "Voltar à visão global")} <span>×</span></button>
          </div>
        )}

        <a className="scroll-cue" href="#story" aria-label={l("向下查看", "Scroll down", "Desplazarse hacia abajo", "Rolar para baixo")}><span>{l("探索大使计划", "DISCOVER THE PROGRAM", "DESCUBRE EL PROGRAMA", "CONHEÇA O PROGRAMA")}</span><i>↓</i></a>
      </section>

      <section className="section story-section" id="story">
        <div className="story-kicker">{l("为什么成为大使 · 计划介绍", "WHY AMBASSADOR · PROGRAM OVERVIEW", "POR QUÉ SER EMBAJADOR · DESCRIPCIÓN DEL PROGRAMA", "POR QUE SER EMBAIXADOR · VISÃO GERAL DO PROGRAMA")}</div>
        <div className="story-shell">
          <div className="section-heading story-heading">
            <div><h2>{l("影响力源于信任", "Influence begins with trust", "La influencia comienza con la confianza", "A influência começa com a confiança")}<br /><span>{l("增长始于连接", "Growth begins with connection", "El crecimiento comienza con la conexión", "O crescimento começa com a conexão")}</span></h2></div>
            <div className="story-connector" aria-hidden="true">
              <div className="story-energy-network">
                <i className="story-energy-orbit" />
                <span className="story-energy-branch branch-1"><i /></span>
                <span className="story-energy-branch branch-2"><i /></span>
                <span className="story-energy-branch branch-3"><i /></span>
                <span className="story-energy-branch branch-4"><i /></span>
                <span className="story-energy-branch branch-5"><i /></span>
                <span className="story-energy-branch branch-6"><i /></span>
                <b className="story-energy-core"><span><i /><i /></span></b>
                <small>{l("声音 · 信任 · 网络 · 增长", "VOICE · TRUST · NETWORK · GROWTH", "VOZ · CONFIANZA · RED · CRECIMIENTO", "VOZ · CONFIANÇA · REDE · CRESCIMENTO")}</small>
              </div>
            </div>
            <div className="story-heading-copy">
              <strong>{l("本地声音 · 真实连接", "LOCAL VOICE · REAL CONNECTION", "VOZ LOCAL · CONEXIÓN REAL", "VOZ LOCAL · CONEXÃO REAL")}</strong>
              <p>{l("Bitunix大使计划寻找愿意用自己的语言、内容与社群连接真实用户的人。无论你的社群规模大小，每一次真诚分享，都可以成为持续影响力的起点。", "The Bitunix Ambassador Program is for people who connect genuine users through their own voice, content, and community. Whatever your audience size, every authentic recommendation can become the start of lasting influence.", "El Programa de Embajadores Bitunix está dirigido a quienes conectan con usuarios reales mediante su voz, contenido y comunidad. Sin importar el tamaño de tu audiencia, cada recomendación auténtica puede iniciar una influencia duradera.", "O Programa de Embaixadores Bitunix é para quem conecta usuários reais por meio da sua voz, conteúdo e comunidade. Independentemente do tamanho do seu público, cada recomendação autêntica pode dar início a uma influência duradoura.")}</p>
            </div>
          </div>
          <div className="story-card-grid">
            {ambassadorPillars.map((item, index) => <article className="story-card" data-index={String(index + 1).padStart(2, "0")} key={item.code}><div><span>0{index + 1} / {l(item.codeZh, item.code, item.codeEs, item.codePt)}</span><i>{item.icon}</i></div><h3>{l(item.title, item.titleEn, item.titleEs, item.titlePt)}</h3><p>{l(item.text, item.textEn, item.textEs, item.textPt)}</p></article>)}
          </div>
        </div>
      </section>

      <section className="section reward-section" id="reward" aria-labelledby="reward-heading">
        <div className="reward-kicker">{l("奖励计划 · 大使奖励", "REWARD PROGRAM · AMBASSADOR REWARDS", "PROGRAMA DE RECOMPENSAS · RECOMPENSAS DE EMBAJADOR", "PROGRAMA DE RECOMPENSAS · RECOMPENSAS DE EMBAIXADOR")}</div>
        <div className="reward-shell">
          <div className="reward-header">
            <div className="reward-heading"><h2 id="reward-heading" className="community-navigation-target" tabIndex={-1}>{l("让每一次真实增长", "Reward every genuine", "Recompensa cada paso", "Recompense cada etapa")}<br />{l("都获得", "step of ", "de crecimiento ", "do crescimento ")}<span>{l("清晰回报", "growth", "auténtico", "verdadeiro")}</span></h2><p>{l("成功邀请真实新用户完成注册、合格入金与有效交易，并通过T+7资格审核后，对应大使即可获得一次性奖励。", "When a genuine new user completes registration, a qualified deposit and trade, then passes the T+7 review, the referring ambassador receives a one-time reward.", "Cuando un nuevo usuario real completa el registro, un depósito y una operación cualificados, y supera la revisión T+7, el embajador que lo refirió recibe una recompensa única.", "Quando um novo usuário real conclui o cadastro, um depósito e uma negociação qualificados e passa pela análise T+7, o embaixador responsável pela indicação recebe uma recompensa única.")}</p></div>
            <div className="reward-motion" aria-hidden="true">
              <span>{l("合格用户 → 奖励", "QUALIFIED USER → REWARD", "USUARIO CUALIFICADO → RECOMPENSA", "USUÁRIO QUALIFICADO → RECOMPENSA")}</span>
              <div className="reward-route"><i className="reward-source">✓</i><b className="reward-route-line" /><i className="reward-route-coin coin-1">$</i><i className="reward-route-coin coin-2">$</i><i className="reward-route-coin coin-3">$</i><strong className="reward-destination">$</strong></div>
              <small>{l("验证 · 奖励", "VERIFIED · REWARDED", "VERIFICADO · RECOMPENSADO", "VERIFICADO · RECOMPENSADO")}</small>
            </div>
            <div className="reward-amount"><div className="reward-amount-top"><span>{l("每位合格用户", "PER QUALIFIED USER", "POR USUARIO CUALIFICADO", "POR USUÁRIO QUALIFICADO")}</span><i>$</i></div><div className="reward-amount-value"><strong>10</strong><b>USDT</b></div><p><strong>{l("每位合格新用户", "For each qualified new user", "Por cada nuevo usuario cualificado", "Por cada novo usuário qualificado")}</strong><span>{l("一次性大使奖励", "One-time ambassador reward", "Recompensa única de embajador", "Recompensa única de embaixador")}</span></p></div>
          </div>
          <div className="reward-flow">
            {rewardSteps.map((item) => <div className="reward-flow-item" key={item.id}><article><div className="reward-step-top"><span>{l("步骤", "STEP", "PASO", "ETAPA")} {item.id}</span><b>{l(item.value, item.valueEn, item.valueEs, item.valuePt)}</b></div><div className="reward-step-visual" aria-hidden="true"><i>{item.id}</i><span /></div><h3>{l(item.title, item.titleEn, item.titleEs, item.titlePt)}</h3><p>{l(item.text, item.textEn, item.textEs, item.textPt)}</p></article></div>)}
          </div>
          <div className="reward-policy-bar"><strong>{l("奖励原则", "REWARD PRINCIPLES", "PRINCIPIOS DE RECOMPENSA", "PRINCÍPIOS DA RECOMPENSA")}</strong><span>{l("一次性任务奖励", "One-time task reward", "Recompensa única por tarea", "Recompensa única por tarefa")}</span><span>{l("不设置多级奖励", "No multi-level rewards", "Sin recompensas multinivel", "Sem recompensas multinível")}</span><span>{l("审核通过后按周发放", "Weekly payout after approval", "Pago semanal tras la aprobación", "Pagamento semanal após aprovação")}</span><span>{l("无需主动领取", "No manual claim needed", "Sin solicitud manual", "Sem resgate manual")}</span></div>
        </div>
      </section>

      <section className="section process-section" id="join">
        <div className="join-kicker">{l("如何参加 · 开始行动", "HOW TO JOIN · GET STARTED", "CÓMO PARTICIPAR · EMPIEZA AHORA", "COMO PARTICIPAR · COMECE AGORA")}</div>
        <div className="process-shell">
          <div className="join-heading">
            <div className="join-heading-main"><h2>{l("从提交申请到开始邀请", "From application to first referral", "De la solicitud al primer referido", "Da candidatura à primeira indicação")}<br /><span>{l("四步即可启程", "in four clear steps", "en cuatro pasos claros", "em quatro etapas claras")}</span></h2><p>{l("提交基本资料并通过资格审核后，即可收到对应的邀请方式与官方支持入口。", "Submit your details and pass the eligibility review to unlock your referral setup and official support.", "Envía tus datos y supera la revisión de elegibilidad para acceder a tu configuración de referidos y al soporte oficial.", "Envie seus dados e passe pela análise de elegibilidade para acessar sua configuração de indicação e o suporte oficial.")}</p></div>
            <div className="join-form-motion" aria-hidden="true">
              <div className="join-form-bar"><span>{l("大使申请", "AMBASSADOR APPLICATION", "SOLICITUD DE EMBAJADOR", "CANDIDATURA A EMBAIXADOR")}</span><i>{l("表格 01", "FORM 01", "FORMULARIO 01", "FORMULÁRIO 01")}</i></div>
              <div className="join-form-field field-uid"><span>UID</span><b>82••••31</b><i>✓</i></div>
              <div className="join-form-field field-region"><span>{l("地区", "REGION", "REGIÓN", "REGIÃO")}</span><b>{l("菲律宾", "PHILIPPINES", "FILIPINAS", "FILIPINAS")}</b><i>✓</i></div>
              <div className="join-form-field field-contact"><span>{l("联系账号", "CONTACT", "CONTACTO", "CONTATO")}</span><b>@COMMUNITY••••</b><i>✓</i></div>
              <div className="join-form-submit"><span>{l("提交申请", "SUBMIT APPLICATION", "ENVIAR SOLICITUD", "ENVIAR CANDIDATURA")}</span><i>✓</i></div>
            </div>
          </div>
          <div className="process-grid join-process-grid">
            {joinSteps.map((item, index) => <article key={item.id} className="process-card"><div className="process-top"><span>{item.id}</span><i>↗</i></div><div className="join-step-graphic" aria-hidden="true"><span /><i>{["▤", "✓", "↗", "◎"][index]}</i><b /></div><h3>{l(item.title, item.titleEn, item.titleEs, item.titlePt)}</h3><p>{l(item.text, item.textEn, item.textEs, item.textPt)}</p><div className="process-scan" /></article>)}
          </div>
          <div className="join-cta-bar"><div><span>{l("准备好开始了吗？", "READY TO START?", "¿LISTO PARA EMPEZAR?", "PRONTO PARA COMEÇAR?")}</span><strong>{l("你的下一次真实分享，可能就是一个新社群的开始。", "Your next genuine recommendation could be the start of a new community.", "Tu próxima recomendación auténtica puede ser el comienzo de una nueva comunidad.", "Sua próxima recomendação autêntica pode ser o início de uma nova comunidade.")}</strong></div><button className="button primary" onClick={openFreshApplication}>{l("立即提交申请", "Apply now", "Solicitar ahora", "Candidatar-se agora")} <span>↗</span></button></div>
        </div>
      </section>

      <section className="section community-section" id="support">
        <div className="support-kicker">{l("官方支持 · 大使支持", "OFFICIAL SUPPORT · AMBASSADOR SUPPORT", "SOPORTE OFICIAL · SOPORTE PARA EMBAJADORES", "SUPORTE OFICIAL · SUPORTE AO EMBAIXADOR")}</div>
        <div className="section-heading split-heading"><div><h2>{l("你负责建立连接", "You create the connection", "Tú creas la conexión", "Você cria a conexão")}<br />{l("Bitunix为你的", "Bitunix supports your ", "Bitunix impulsa tu ", "A Bitunix apoia seu ")}<span>{l("增长提供支持", "growth", "crecimiento", "crescimento")}</span></h2></div><p>{l("申请前后都可以加入对应地区的公开咨询社群，获取报名与规则答疑；审核通过后，还将获得AI增长工具和大使成长资源。", "Join your regional public help community before or after applying for application and rule guidance. Once approved, you also receive AI growth tools and ambassador resources.", "Únete a la comunidad pública de ayuda de tu región antes o después de solicitar para resolver dudas sobre la solicitud y las reglas. Tras la aprobación, también recibirás herramientas de IA y recursos para embajadores.", "Entre na comunidade pública de suporte da sua região antes ou depois da candidatura para tirar dúvidas sobre inscrição e regras. Após a aprovação, você também receberá ferramentas de IA e recursos para embaixadores.")}</p></div>
        <div className="support-region-selector">
          <div className="support-region-label"><strong>{l("选择您的区域", "Choose your region", "Elige tu región", "Escolha sua região")}</strong><small>{l("请选择大使计划所在市场，查看对应的语言、社群与成长支持", "Select your ambassador market to see the relevant language, community, and growth support.", "Selecciona tu mercado de embajador para ver el idioma, la comunidad y el apoyo al crecimiento correspondientes.", "Selecione seu mercado de embaixador para ver o idioma, a comunidade e o suporte ao crescimento correspondentes.")}</small></div>
          <div className="community-region-tabs" role="group" aria-label={l("选择您的大使区域", "Choose your ambassador region", "Elige tu región de embajador", "Escolha sua região de embaixador")}>
            {regions.map((region) => <button type="button" key={region.name} className={selectedRegion === region.name ? "is-active" : ""} aria-pressed={selectedRegion === region.name} onClick={() => setSelectedRegion(region.name)}><span>{region.accent}</span><div><strong>{l(region.name, region.nameEn, region.nameEs, region.namePt)}</strong><small>{language === "zh" ? toTraditionalChinese(supportRegionLanguages[region.name]) : region.note}</small></div><b>{l("选择", "Select", "Elegir", "Selecionar")}</b></button>)}
          </div>
        </div>
        <div className="support-grid">
          <article className="support-card official-community-card">
            <div className="support-card-top"><span>01 / {l("地区社群", "REGIONAL COMMUNITY", "COMUNIDAD REGIONAL", "COMUNIDADE REGIONAL")}</span><b>{l("公开咨询", "PUBLIC HELP", "AYUDA PÚBLICA", "SUPORTE PÚBLICO")}</b></div>
            <div className="support-network-motion" aria-hidden="true"><i className="network-hub">◎</i><span className="network-node n1" /><span className="network-node n2" /><span className="network-node n3" /><span className="network-node n4" /><b className="network-ring r1" /><b className="network-ring r2" /></div>
            <h3>{l("有问题？进入地区社群直接询问", "Questions? Ask in your regional community", "¿Tienes preguntas? Consulta en tu comunidad regional", "Tem dúvidas? Pergunte na sua comunidade regional")}</h3><p>{l("扫描二维码或点击链接加入地区公开咨询社群。关于报名、审核流程、活动规则或大使成长的问题，我们会在社群中及时解答；请勿发送个人申请资料或敏感凭据。", "Scan the QR code or use the link to join the regional public help community. Ask about applications, review processes, program rules, or ambassador growth, but never post application details or sensitive credentials.", "Escanea el código QR o utiliza el enlace para unirte a la comunidad pública de ayuda regional. Consulta sobre solicitudes, revisión, reglas o crecimiento, pero nunca publiques datos de la solicitud ni credenciales sensibles.", "Escaneie o QR Code ou use o link para entrar na comunidade pública de suporte regional. Tire dúvidas sobre candidatura, análise, regras ou crescimento, mas nunca publique dados da candidatura ou credenciais sensíveis.")}</p>
            <div className="support-tags"><span>{l("官方通知", "Official updates", "Novedades oficiales", "Novidades oficiais")}</span><span>{l("本地语言", "Local languages", "Idiomas locales", "Idiomas locais")}</span><span>{l("规则答疑", "Rule guidance", "Orientación sobre reglas", "Orientação sobre regras")}</span><span>{l("大使交流", "Peer exchange", "Intercambio entre embajadores", "Troca entre embaixadores")}</span></div>
            <div className="community-join-panel">
              <a className="community-qr-frame" href={activeTelegramCommunity.url} target="_blank" rel="noopener noreferrer" aria-label={l(`扫描加入${activeSupportRegionName} Telegram 社群`, `Scan to join the ${activeSupportRegionName} Telegram community`, `Escanea para unirte a la comunidad de Telegram de ${activeSupportRegionName}`, `Escaneie para entrar na comunidade do Telegram de ${activeSupportRegionName}`)}>
                {/* Static QR assets must remain unmodified so scanners can read every module exactly. */}
                <img src={publicAssetUrl(activeTelegramCommunity.qrImage)} width="160" height="160" alt={l(`${activeSupportRegionName} Telegram 社群二维码`, `${activeSupportRegionName} Telegram community QR code`, `Código QR de la comunidad de Telegram de ${activeSupportRegionName}`, `QR Code da comunidade do Telegram de ${activeSupportRegionName}`)} />
                <span>{l("扫码加入", "Scan to join", "Escanea para unirte", "Escaneie para entrar")}</span>
              </a>
              <div className="community-join-copy">
                <span className="community-region-badge">TG · {activeSupportRegionName}</span>
                <strong>{l(`${activeSupportRegionName} Telegram 公开咨询社群`, `Public ${activeSupportRegionName} Telegram help community`, `Comunidad pública de ayuda de Telegram de ${activeSupportRegionName}`, `Comunidade pública de suporte do Telegram de ${activeSupportRegionName}`)}</strong>
                <p>{l("有任何问题都可以加入社群询问，我们会及时为你解答。", "Join the community whenever you have a question. Our team will help you promptly.", "Únete a la comunidad cuando tengas alguna pregunta. Nuestro equipo te ayudará lo antes posible.", "Entre na comunidade sempre que tiver alguma dúvida. Nossa equipe ajudará você o mais rápido possível.")}</p>
                <div className="community-join-actions">
                  <a className="support-button primary" href={activeTelegramCommunity.url} target="_blank" rel="noopener noreferrer">{l("加入 Telegram 社群", "Join Telegram community", "Unirse a la comunidad", "Entrar na comunidade")} <span>↗</span></a>
                  <a className="community-raw-link" href={activeTelegramCommunity.url} target="_blank" rel="noopener noreferrer">{activeTelegramCommunity.url}</a>
                </div>
              </div>
            </div>
          </article>
          <article className="support-card ai-support-card">
            <div className="support-card-top"><span>02 / {l("AI增长工具", "AI GROWTH TOOLS", "HERRAMIENTAS DE CRECIMIENTO CON IA", "FERRAMENTAS DE CRESCIMENTO COM IA")}</span><b>{l("内容支持", "CONTENT SUPPORT", "SOPORTE DE CONTENIDO", "SUPORTE DE CONTEÚDO")}</b></div>
            <div className="support-ai-motion" aria-hidden="true"><div className="ai-prompt"><span>{l("输入一个想法", "Enter an idea", "Escribe una idea", "Digite uma ideia")}</span><i /></div><b>AI</b><div className="ai-output"><span>{l("本地文案", "Local copy", "Texto local", "Texto local")}</span><span>{l("海报创意", "Visual ideas", "Ideas visuales", "Ideias visuais")}</span><span>{l("视频脚本", "Video scripts", "Guiones de video", "Roteiros de vídeo")}</span></div></div>
            <h3>{l("让一个想法快速变成可以发布的内容", "Turn one idea into publish-ready content", "Convierte una idea en contenido listo para publicar", "Transforme uma ideia em conteúdo pronto para publicar")}</h3><p>{l("获得面向大使场景的AI工具与内容模板，辅助生成本地语言文案、社群公告、活动介绍、海报创意和短视频脚本。", "Use ambassador-focused AI tools and templates to create local-language copy, community announcements, campaign explainers, visual concepts, and short-video scripts.", "Usa herramientas y plantillas de IA para crear textos en tu idioma, anuncios para la comunidad, explicaciones de campañas, conceptos visuales y guiones de video corto.", "Use ferramentas e modelos de IA para criar textos no seu idioma, comunicados para a comunidade, explicações de campanhas, conceitos visuais e roteiros de vídeos curtos.")}</p>
            <div className="support-tags"><span>{l("AI本地化文案", "AI localisation", "Localización con IA", "Localização com IA")}</span><span>{l("多语言翻译", "Translation", "Traducción", "Tradução")}</span><span>{l("社媒内容", "Social content", "Contenido social", "Conteúdo social")}</span><span>{l("活动创意", "Campaign ideas", "Ideas de campaña", "Ideias de campanha")}</span></div>
            <button type="button" className="support-button" onClick={() => notify(l("AI增长工具将在申请通过后提供", "AI growth tools will be available after approval.", "Las herramientas de IA estarán disponibles tras la aprobación.", "As ferramentas de IA estarão disponíveis após a aprovação."))}>{l("查看AI增长工具", "Explore AI growth tools", "Explorar herramientas de IA", "Explorar ferramentas de IA")} <span>→</span></button>
          </article>
          <article className="support-card academy-support-card">
            <div className="support-card-top"><span>03 / {l("大使成长", "AMBASSADOR GROWTH", "CRECIMIENTO DEL EMBAJADOR", "CRESCIMENTO DO EMBAIXADOR")}</span><b>{l("培训支持", "LEARNING SUPPORT", "APOYO FORMATIVO", "SUPORTE DE APRENDIZAGEM")}</b></div>
            <div className="support-path-motion" aria-hidden="true"><i>{l("启程", "Start", "Empezar", "Começar")}</i><b /><i>{l("学习", "Learn", "Aprender", "Aprender")}</i><b /><i>{l("成长", "Grow", "Crecer", "Crescer")}</i></div>
            <h3>{l("从第一次分享走向持续增长", "Grow beyond your first recommendation", "Crece más allá de tu primera recomendación", "Cresça além da sua primeira recomendação")}</h3><p>{l("获得计划介绍、邀请方式教程、线上Zoom说明会和活动运营建议。表现优秀的大使，还有机会参与官方专题活动及后续线下交流。", "Access program introductions, referral tutorials, live Zoom sessions, and campaign guidance. High-performing ambassadors may also join official features and future offline events.", "Accede a presentaciones del programa, tutoriales de referidos, sesiones de Zoom y orientación para campañas. Los embajadores destacados también podrán participar en acciones oficiales y futuros eventos presenciales.", "Acesse apresentações do programa, tutoriais de indicação, sessões no Zoom e orientações para campanhas. Embaixadores de destaque também poderão participar de ações oficiais e futuros eventos presenciais.")}</p>
            <div className="support-tags"><span>{l("新手教程", "Starter guides", "Guías iniciales", "Guias iniciais")}</span><span>{l("Zoom培训", "Zoom training", "Formación por Zoom", "Treinamento pelo Zoom")}</span><span>{l("运营方法", "Growth methods", "Métodos de crecimiento", "Métodos de crescimento")}</span><span>{l("活动机会", "Event access", "Acceso a eventos", "Acesso a eventos")}</span></div>
            <button type="button" className="support-button" onClick={() => notify(l("成长支持将在申请通过后开放", "Growth support will open after approval.", "El apoyo al crecimiento se activará tras la aprobación.", "O suporte ao crescimento será liberado após a aprovação."))}>{l("了解成长路径", "Explore the growth path", "Explorar la ruta de crecimiento", "Explorar a jornada de crescimento")} <span>→</span></button>
          </article>
        </div>
      </section>

      <section className="section participant-section" id="participants">
        <div className="participant-kicker">{l("面向更多人 · 谁可以参加", "OPEN TO MORE PEOPLE · WHO CAN JOIN", "ABIERTO A MÁS PERSONAS · QUIÉN PUEDE PARTICIPAR", "ABERTO A MAIS PESSOAS · QUEM PODE PARTICIPAR")}</div>
        <div className="section-heading split-heading"><div><h2>{l("每一份真实影响力", "Every genuine influence", "Toda influencia auténtica", "Toda influência autêntica")}<br />{l("都值得被", "deserves to be ", "merece ser ", "merece ser ")}<span>{l("看见", "seen", "reconocida", "reconhecida")}</span></h2></div><p>{l("普通用户与现有代理/KOL均可申请加入。计划尊重现有合作关系，也让每一次真实邀请得到清晰记录。", "Individual users, existing partners, and KOLs can all apply. The program respects existing partnerships while clearly recording every genuine referral.", "Los usuarios individuales, socios actuales y KOL pueden solicitar participar. El programa respeta las colaboraciones existentes y registra claramente cada referido auténtico.", "Usuários individuais, parceiros atuais e KOLs podem se candidatar. O programa respeita as parcerias existentes e registra claramente cada indicação autêntica.")}</p></div>

        <div className="participant-relation-map">
          <div className="relation-copy">
            <span>{l("关系延续 · 连接保持不变", "RELATION CONTINUES · CONNECTIONS STAY INTACT", "LA RELACIÓN CONTINÚA · LAS CONEXIONES SE MANTIENEN", "A RELAÇÃO CONTINUA · AS CONEXÕES SÃO PRESERVADAS")}</span>
            <strong>{l("原有关系持续保留", "Existing relationships remain protected", "Las relaciones existentes permanecen protegidas", "As relações existentes permanecem protegidas")}</strong>
            <p>{l("普通用户成为大使后，连接仍在原有合作体系中延伸；邀请成果则计入发起连接的大使。", "When an individual user becomes an ambassador, the connection continues within the existing partnership structure while referral results are credited to the ambassador who made the introduction.", "Cuando un usuario se convierte en embajador, la conexión continúa dentro de la estructura de colaboración existente y los resultados se atribuyen al embajador que realizó la recomendación.", "Quando um usuário se torna embaixador, a conexão continua dentro da estrutura de parceria existente, e os resultados são atribuídos ao embaixador que fez a indicação.")}</p>
          </div>
          <div className="relation-motion" aria-hidden="true">
            <div className="relation-node relation-partner"><i>01</i><b>{l("代理 / KOL", "Partner / KOL", "Socio / KOL", "Parceiro / KOL")}</b></div>
            <div className="relation-line"><i /><i /><i /></div>
            <div className="relation-node relation-ambassador"><i>02</i><b>{l("用户大使", "User ambassador", "Usuario embajador", "Usuário embaixador")}</b></div>
            <div className="relation-line"><i /><i /><i /></div>
            <div className="relation-node relation-user"><i>03</i><b>{l("新用户", "New user", "Nuevo usuario", "Novo usuário")}</b></div>
          </div>
        </div>

        <div className="participant-grid">{participantTypes.map((item, index) => <article className={`participant-card is-${item.kind}`} key={item.code}>
          <div className="participant-top"><span>0{index + 1}</span><b>{l(item.code, item.codeEn, item.codeEs, item.codePt)}</b></div>
          <div className="participant-card-visual" aria-hidden="true"><i /><i /><i /><b>{item.kind === "user" ? "◎" : "◇"}</b></div>
          <h3>{l(item.title, item.titleEn, item.titleEs, item.titlePt)}</h3><p>{l(item.text, item.textEn, item.textEs, item.textPt)}</p><small>{l(item.note, item.noteEn, item.noteEs, item.notePt)}</small>
        </article>)}</div>
      </section>

      <section className="section rules-section" id="rules">
        <div className="rules-kicker">{l("规则与说明 · 活动规则", "RULES & NOTES · PROGRAM RULES", "REGLAS Y NOTAS · REGLAS DEL PROGRAMA", "REGRAS E NOTAS · REGRAS DO PROGRAMA")}</div>
        <div className="rules-heading">
          <h2>{l("真实邀请有标准", "Clear standards for genuine referrals", "Estándares claros para referidos auténticos", "Critérios claros para indicações autênticas")}<br />{l("清晰回报", "Transparent rewards, ", "Recompensas transparentes, ", "Recompensas transparentes, ")}<span>{l("有依据", "verified results", "resultados verificados", "resultados verificados")}</span></h2>
          <p>{l("完成条件只是第一步。真实、有效并通过审核的邀请，才会被计入大使成果。", "Meeting the task requirements is only the first step. A referral counts only when it is genuine, valid, and approved.", "Cumplir los requisitos es solo el primer paso. Un referido cuenta únicamente si es auténtico, válido y aprobado.", "Cumprir os requisitos é apenas o primeiro passo. Uma indicação só conta quando é autêntica, válida e aprovada.")}</p>
        </div>

        <div className="rules-key-panel">
          <div className="rules-reward">
            <span>{l("每位合格新用户", "Per qualified new user", "Por cada nuevo usuario cualificado", "Por cada novo usuário qualificado")}</span>
            <strong>10 <small>USDT</small></strong>
            <p>{l("一次性大使奖励", "One-time ambassador reward", "Recompensa única de embajador", "Recompensa única de embaixador")}</p>
          </div>
          <div className="rules-condition-chain" aria-label={l("合格新用户需要完成的四项条件", "Four requirements for a qualified new user", "Cuatro requisitos para un nuevo usuario cualificado", "Quatro requisitos para um novo usuário qualificado")}>
            <div><i>01</i><b>{l("首次注册", "First registration", "Primer registro", "Primeiro cadastro")}</b><small>{l("使用大使邀请方式", "Uses ambassador referral", "Usa el referido del embajador", "Usa a indicação do embaixador")}</small></div>
            <span><i /></span>
            <div><i>02</i><b>100 USDT</b><small>{l("合格外部净入金", "Qualified external net deposit", "Depósito externo neto cualificado", "Depósito externo líquido qualificado")}</small></div>
            <span><i /></span>
            <div><i>03</i><b>{l("有效交易", "Qualified trade", "Operación válida", "Negociação válida")}</b><small>{l("至少完成1笔", "At least one trade", "Al menos una operación", "Pelo menos uma negociação")}</small></div>
            <span><i /></span>
            <div><i>04</i><b>T+7</b><small>{l("观察与资格审核", "Observation and review", "Observación y revisión", "Observação e análise")}</small></div>
          </div>
        </div>

        <div className="rules-list">
          {(language === "zh" ? publicRules : language === "es" ? publicRulesEs : language === "pt" ? publicRulesPt : publicRulesEn).map(([title, text], index) => <article key={title} data-index={String(index + 1).padStart(2, "0")}><span>{String(index + 1).padStart(2, "0")}</span><div><h3>{language === "zh" ? toTraditionalChinese(title) : title}</h3><p>{language === "zh" ? toTraditionalChinese(text) : text}</p></div></article>)}
        </div>

        <div className="important-notes">
          <div><span>✓</span><strong>{l("真实邀请原则", "Genuine referral principles", "Principios de referidos auténticos", "Princípios de indicações autênticas")}</strong></div>
          <ul><li>{l("只计算符合条件的真实新用户", "Only genuine new users who meet all requirements are counted", "Solo se cuentan nuevos usuarios reales que cumplan todos los requisitos", "Somente novos usuários reais que atendam a todos os requisitos são contabilizados")}</li><li>{l("异常注册或交易行为不计入奖励", "Abnormal registration or trading activity is excluded", "Los registros u operaciones anómalos quedan excluidos", "Cadastros ou negociações anormais são excluídos")}</li><li>{l("最终结果以Bitunix平台审核记录为准", "Final results follow Bitunix platform review records", "Los resultados finales se rigen por los registros de revisión de Bitunix", "Os resultados finais seguem os registros de análise da Bitunix")}</li></ul>
        </div>
      </section>

      <section className="section faq-section" id="faq" aria-labelledby="faq-heading">
        <div className="section-heading split-heading"><div><span className="eyebrow">FAQ · {l("常见问题", "COMMON QUESTIONS", "PREGUNTAS FRECUENTES", "PERGUNTAS FREQUENTES")}</span><h2 id="faq-heading" className="community-navigation-target" tabIndex={-1}>{l("还有疑问？", "Questions? ", "¿Tienes preguntas? ", "Tem dúvidas? ")}<span>{l("这里先回答", "Start here", "Empieza aquí", "Comece aqui")}</span></h2></div><p>{l("如果账号情况比较特殊，可以在报名表留下说明。申请前后都可以通过对应地区的公开咨询社群了解一般流程，但不要在群内发送个人申请资料。", "If your account situation is unusual, add a note to your application. You can ask general process questions in your regional public help community before or after applying, but never post personal application details.", "Si la situación de tu cuenta es particular, añade una nota a la solicitud. Puedes preguntar sobre el proceso en la comunidad pública regional antes o después de solicitar, pero nunca publiques datos personales de la solicitud.", "Se a situação da sua conta for específica, adicione uma observação à candidatura. Você pode tirar dúvidas gerais na comunidade pública regional antes ou depois de se candidatar, mas nunca publique dados pessoais da candidatura.")}</p></div>
        <div className="faq-list">{(language === "zh" ? faqs : language === "es" ? faqsEs : language === "pt" ? faqsPt : faqsEn).map(([question, answer], index) => <details key={question} open={index === 0}><summary><span>{String(index + 1).padStart(2, "0")}</span><strong>{language === "zh" ? toTraditionalChinese(question) : question}</strong><i>＋</i></summary><p>{language === "zh" ? toTraditionalChinese(answer) : answer}</p></details>)}</div>
      </section>

      <section className="final-cta">
        <div className="cta-glow" aria-hidden="true" />
        <div className="eyebrow">{l("你的影响力从这里开始", "YOUR INFLUENCE STARTS HERE", "TU INFLUENCIA COMIENZA AQUÍ", "SUA INFLUÊNCIA COMEÇA AQUI")}</div>
        <h2>{l("一次真实分享，", "One genuine recommendation", "Una recomendación auténtica", "Uma recomendação autêntica")}<br />{l("可以连接", "can unlock ", "puede abrir ", "pode abrir ")}<span>{l("更多可能", "more possibilities", "más posibilidades", "mais possibilidades")}</span>.</h2>
        <p>{l("加入Bitunix全球大使计划，让你的语言、社群和影响力被更多人看见。", "Join the Bitunix Global Ambassador Program and let more people discover your voice, community, and influence.", "Únete al Programa Global de Embajadores Bitunix y permite que más personas descubran tu voz, tu comunidad y tu influencia.", "Participe do Programa Global de Embaixadores Bitunix e permita que mais pessoas conheçam sua voz, sua comunidade e sua influência.")}</p>
        <button className="button hero-primary" onClick={openFreshApplication}>{l("提交大使申请", "Apply now", "Solicitar ahora", "Candidatar-se agora")} <span>↗</span></button>
      </section>

      <footer className="site-footer">
        <Brand language={language} />
        <p>{l("本计划奖励属于推广任务奖励，不构成投资建议或收益承诺。参与资格、产品范围及奖励发放受活动条款和当地适用规则限制。", "Program rewards are promotional task rewards and do not constitute investment advice or a guarantee of returns. Eligibility, product scope, and payouts are subject to program terms and applicable local rules.", "Las recompensas del programa son incentivos promocionales por tareas y no constituyen asesoramiento de inversión ni garantía de rentabilidad. La elegibilidad, el alcance de los productos y los pagos están sujetos a las condiciones del programa y a las normas locales aplicables.", "As recompensas do programa são incentivos promocionais por tarefas e não constituem aconselhamento de investimento nem garantia de retorno. A elegibilidade, o escopo dos produtos e os pagamentos estão sujeitos aos termos do programa e às regras locais aplicáveis.")}</p>
        <div><a href="#rules">{l("活动规则", "Program rules", "Reglas del programa", "Regras do programa")}</a><a href="#faq">{l("常见问题", "FAQ", "Preguntas frecuentes", "Perguntas frequentes")}</a><a href="https://www.bitunix.com/" target="_blank" rel="noreferrer">Bitunix.com ↗</a><span>© 2026 Bitunix</span></div>
      </footer>

      <ApplicationModal key={selectedRegion} open={modalOpen} onClose={closeModal} initialMarket={selectedRegion} language={language} onLanguageChange={changeLanguage} />
      <CommunityHubModal
        open={communityModalOpen}
        onClose={closeCommunityModal}
        onApply={openApplicationFromCommunity}
        onNavigate={navigateFromCommunity}
        language={language}
        onLanguageChange={changeLanguage}
        selectedRegion={selectedRegion}
        onRegionChange={setSelectedRegion}
      />
    </main>
  );
}
