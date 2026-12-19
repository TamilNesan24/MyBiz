import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Bot,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Facebook,
  Globe,
  Instagram,
  Megaphone,
  MessageCircle,
  Phone,
  Plus,
  Search,
  Send,
  ShoppingCart,
  X,
} from 'lucide-react';
import { usePos } from '../../context/PosContext';
import {
  BotRule,
  EnquiryStatus,
  OfferBroadcast,
  SalesEnquiry,
  SocialChannel,
} from '../../types/pos';
import { formatInr } from '../../utils/currency';

type SocialTab = 'enquiries' | 'bot' | 'broadcasts' | 'channels';
type EnquiryFilter = 'all' | EnquiryStatus;

function formatChannelLabel(channel: SocialChannel | 'all' | 'both'): string {
  if (channel === 'whatsapp') return 'WhatsApp';
  if (channel === 'instagram') return 'Instagram';
  if (channel === 'facebook') return 'Facebook';
  if (channel === 'both') return 'WhatsApp + Instagram';
  return 'All Channels';
}

function formatStatusLabel(status: EnquiryStatus): string {
  if (status === 'new') return 'New';
  if (status === 'quoted') return 'Quoted';
  if (status === 'converted') return 'Converted to Bill';
  return 'Closed';
}

function formatAudienceLabel(audience: OfferBroadcast['audience']): string {
  if (audience === 'khata_members') return 'Regular Credit Customers';
  if (audience === 'recent_buyers') return 'Recent Repeat Buyers';
  return 'All Saved Customers';
}

function formatTimeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.max(1, Math.floor(diffMs / 60000));
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
}

export const SocialHubView: React.FC = () => {
  const {
    snapshot,
    activeSubdomain,
    isMutating,
    showToast,
    updateTenantPlan,
    saveSocialConfig,
    saveBotRule,
    sendOfferBroadcast,
    createSalesEnquiry,
    updateSalesEnquiry,
    loadEnquiryIntoPos,
  } = usePos();

  const [activeTab, setActiveTab] = useState<SocialTab>('enquiries');
  const [enquiryFilter, setEnquiryFilter] = useState<EnquiryFilter>('all');
  const [enquirySearch, setEnquirySearch] = useState('');
  const [selectedEnquiryId, setSelectedEnquiryId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState('');

  // Simulate enquiry modal state
  const [simModalOpen, setSimModalOpen] = useState(false);
  const [simName, setSimName] = useState('');
  const [simContact, setSimContact] = useState('');
  const [simChannel, setSimChannel] = useState<SocialChannel>('whatsapp');
  const [simMessage, setSimMessage] = useState('');
  const [simItemsSummary, setSimItemsSummary] = useState('');
  const [simEstValue, setSimEstValue] = useState('450');

  // Bot & Channel form state
  const [waConnected, setWaConnected] = useState(true);
  const [waNumber, setWaNumber] = useState('');
  const [waDisplayName, setWaDisplayName] = useState('');
  const [igHandle, setIgHandle] = useState('');
  const [fbPage, setFbPage] = useState('');
  const [autoReplyEnabled, setAutoReplyEnabled] = useState(true);
  const [sendBillOnWa, setSendBillOnWa] = useState(true);
  const [welcomeMsg, setWelcomeMsg] = useState('');
  const [awayMsg, setAwayMsg] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Bot rule editor state
  const [editingRuleId, setEditingRuleId] = useState<string | undefined>(undefined);
  const [ruleKeyword, setRuleKeyword] = useState('');
  const [ruleChannel, setRuleChannel] = useState<'whatsapp' | 'instagram' | 'all'>('all');
  const [ruleReply, setRuleReply] = useState('');
  const [ruleActive, setRuleActive] = useState(true);

  // Broadcast composer state
  const [brdTitle, setBrdTitle] = useState('');
  const [brdChannel, setBrdChannel] = useState<'whatsapp' | 'instagram' | 'both'>('whatsapp');
  const [brdAudience, setBrdAudience] =
    useState<OfferBroadcast['audience']>('all_customers');
  const [brdCode, setBrdCode] = useState('');
  const [brdValidUntil, setBrdValidUntil] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 3);
    return d.toISOString().slice(0, 10);
  });
  const [brdBody, setBrdBody] = useState('');

  const tenant = snapshot?.tenant;
  const outlet = snapshot?.outlet;
  const socialConfig = snapshot?.social_config;

  useEffect(() => {
    if (!outlet) return;
    setWaConnected(socialConfig?.is_whatsapp_connected ?? false);
    setWaNumber(socialConfig?.whatsapp_number ?? outlet.phone ?? '');
    setWaDisplayName(socialConfig?.whatsapp_display_name ?? outlet.name);
    setIgHandle(socialConfig?.instagram_handle ?? '');
    setFbPage(socialConfig?.facebook_page ?? '');
    setAutoReplyEnabled(socialConfig?.auto_reply_enabled ?? true);
    setSendBillOnWa(socialConfig?.send_bill_receipt_on_wa ?? true);
    setWelcomeMsg(
      socialConfig?.welcome_bot_message ??
        `Vanakkam! Welcome to ${outlet.name}. Share your order list or weight requirement and our counter team will confirm immediately.`
    );
    setAwayMsg(
      socialConfig?.away_bot_message ??
        `Thank you for messaging ${outlet.name}. Counter hours are 6:30 AM – 10:00 PM. Leave your order and we will confirm first thing.`
    );
  }, [outlet, socialConfig]);

  const enquiries = useMemo(() => snapshot?.sales_enquiries ?? [], [snapshot?.sales_enquiries]);
  const botRules = useMemo(() => snapshot?.bot_rules ?? [], [snapshot?.bot_rules]);
  const broadcasts = useMemo(
    () => snapshot?.offer_broadcasts ?? [],
    [snapshot?.offer_broadcasts]
  );

  const filteredEnquiries = useMemo(() => {
    const q = enquirySearch.trim().toLowerCase();
    return enquiries.filter((e) => {
      if (enquiryFilter !== 'all' && e.status !== enquiryFilter) return false;
      if (!q) return true;
      return (
        e.customer_name.toLowerCase().includes(q) ||
        e.phone_or_handle.toLowerCase().includes(q) ||
        e.message.toLowerCase().includes(q) ||
        (e.requested_items_summary ?? '').toLowerCase().includes(q)
      );
    });
  }, [enquiries, enquiryFilter, enquirySearch]);

  const selectedEnquiry: SalesEnquiry | null = useMemo(() => {
    if (filteredEnquiries.length === 0) return null;
    if (selectedEnquiryId) {
      const match = filteredEnquiries.find((e) => e.enquiry_id === selectedEnquiryId);
      if (match) return match;
    }
    return filteredEnquiries[0];
  }, [filteredEnquiries, selectedEnquiryId]);

  useEffect(() => {
    if (selectedEnquiry) {
      setReplyDraft(selectedEnquiry.last_reply_text ?? '');
    } else {
      setReplyDraft('');
    }
  }, [selectedEnquiry]);

  const estimatedRecipients = useMemo(() => {
    if (!snapshot) return 0;
    const totalCustomers = snapshot.customers.length;
    if (brdAudience === 'khata_members') {
      return snapshot.customers.filter((c) => c.khata_balance > 0).length;
    }
    if (brdAudience === 'recent_buyers') {
      const uniqueRecent = new Set(
        snapshot.orders.filter((o) => o.customer_phone).map((o) => o.customer_phone)
      );
      return Math.max(uniqueRecent.size, Math.min(totalCustomers, 4));
    }
    return totalCustomers;
  }, [brdAudience, snapshot]);

  const kpiStats = useMemo(() => {
    const openEnquiries = enquiries.filter(
      (e) => e.status === 'new' || e.status === 'quoted'
    ).length;
    const convertedCount = enquiries.filter((e) => e.status === 'converted').length;
    const botHitsToday = botRules.reduce((sum, r) => sum + r.hits_today, 0);
    const connectedCount =
      (socialConfig?.is_whatsapp_connected ? 1 : 0) +
      (socialConfig?.instagram_handle?.trim() ? 1 : 0) +
      (socialConfig?.facebook_page?.trim() ? 1 : 0);

    return {
      connectedCount,
      openEnquiries,
      convertedCount,
      botHitsToday,
      broadcastsCount: broadcasts.length,
    };
  }, [botRules, broadcasts.length, enquiries, socialConfig]);

  if (!snapshot || !tenant || !outlet) return null;

  // Starter Plan Gate View
  if (tenant.plan !== 'premium') {
    return (
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-6">
            <div className="space-y-2 max-w-2xl">
              <div className="text-xs font-mono text-slate-500">
                {tenant.name} · Current Plan: MyBiz Starter · {activeSubdomain}
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                Unlock WhatsApp &amp; Instagram Sales Automation
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                Connect your shop&apos;s WhatsApp Business number and Instagram handle directly to
                the POS counter. Auto-reply to rate enquiries, broadcast weekend offers to Khata
                regulars, and convert incoming messages into weighted POS bills in one click.
              </p>
            </div>

            <button
              type="button"
              disabled={isMutating}
              onClick={() => void updateTenantPlan('premium')}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-brand-primary text-sm font-semibold whitespace-nowrap shrink-0 min-h-[44px] shadow-sm disabled:opacity-60"
            >
              <Crown className="w-4 h-4" aria-hidden="true" />
              {isMutating ? 'Activating...' : 'Activate MyBiz Premium'}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-3">
              <div className="flex items-baseline justify-between border-b border-slate-100 pb-2">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    MyBiz Starter (Active)
                  </h2>
                  <p className="text-xs text-slate-500">For single-counter billing operations</p>
                </div>
                <span className="font-mono tabular-nums text-sm font-semibold text-slate-700">
                  ₹999 / mo
                </span>
              </div>
              <ul className="space-y-2 text-sm text-slate-600">
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                  Weighted kg/g &amp; ₹-worth counter billing
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                  58mm &amp; 80mm thermal GST receipts
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                  Single-computer whitelisted POS link
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                  6-digit shop key &amp; optional cashier PIN
                </li>
              </ul>
            </div>

            <div className="space-y-3 bg-slate-50 border border-slate-200 rounded-xl p-4">
              <div className="flex items-baseline justify-between border-b border-slate-200 pb-2">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    MyBiz Premium
                  </h2>
                  <p className="text-xs text-slate-500">
                    For growing shops taking WhatsApp &amp; DM orders
                  </p>
                </div>
                <span className="font-mono tabular-nums text-sm font-bold text-brand-primary">
                  ₹1,999 / mo
                </span>
              </div>
              <ul className="space-y-2 text-sm text-slate-700">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                  Unified WhatsApp &amp; Instagram Sales Enquiries Inbox
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                  24/7 Keyword Auto-Reply Bot (today&apos;s rates, halal, timing)
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                  Offer Broadcasts to Saved Customers &amp; Khata Members
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                  One-tap Enquiry-to-POS Cart &amp; WhatsApp Bill Receipt
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const handleSaveChannelConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveSocialConfig({
      is_whatsapp_connected: waConnected,
      whatsapp_number: waNumber,
      whatsapp_display_name: waDisplayName,
      instagram_handle: igHandle,
      facebook_page: fbPage,
      auto_reply_enabled: autoReplyEnabled,
      send_bill_receipt_on_wa: sendBillOnWa,
      welcome_bot_message: welcomeMsg,
      away_bot_message: awayMsg,
    });
  };

  const handleSaveBotSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveSocialConfig({
      is_whatsapp_connected: waConnected,
      whatsapp_number: waNumber,
      whatsapp_display_name: waDisplayName,
      instagram_handle: igHandle,
      facebook_page: fbPage,
      auto_reply_enabled: autoReplyEnabled,
      send_bill_receipt_on_wa: sendBillOnWa,
      welcome_bot_message: welcomeMsg,
      away_bot_message: awayMsg,
    });
  };

  const handleSubmitBotRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruleKeyword.trim() || !ruleReply.trim()) return;
    await saveBotRule({
      rule_id: editingRuleId,
      trigger_keyword: ruleKeyword,
      channel: ruleChannel,
      reply_template: ruleReply,
      is_active: ruleActive,
    });
    setEditingRuleId(undefined);
    setRuleKeyword('');
    setRuleChannel('all');
    setRuleReply('');
    setRuleActive(true);
  };

  const startEditRule = (rule: BotRule) => {
    setEditingRuleId(rule.rule_id);
    setRuleKeyword(rule.trigger_keyword);
    setRuleChannel(rule.channel);
    setRuleReply(rule.reply_template);
    setRuleActive(rule.is_active);
  };

  const handleToggleRule = async (rule: BotRule) => {
    await saveBotRule({
      rule_id: rule.rule_id,
      trigger_keyword: rule.trigger_keyword,
      channel: rule.channel,
      reply_template: rule.reply_template,
      is_active: !rule.is_active,
    });
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!brdTitle.trim() || !brdBody.trim()) return;
    await sendOfferBroadcast({
      title: brdTitle,
      channel: brdChannel,
      audience: brdAudience,
      message_body: brdBody,
      discount_code: brdCode.trim() || undefined,
      valid_until: brdValidUntil,
      recipient_count: Math.max(1, estimatedRecipients),
    });
    setBrdTitle('');
    setBrdCode('');
    setBrdBody('');
  };

  const handleSimulateEnquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!simName.trim() || !simContact.trim() || !simMessage.trim()) return;
    const created = await createSalesEnquiry({
      customer_name: simName,
      phone_or_handle: simContact,
      channel: simChannel,
      message: simMessage,
      requested_items_summary: simItemsSummary.trim() || undefined,
      estimated_value_inr: Number(simEstValue) || 0,
    });
    setSelectedEnquiryId(created.enquiry_id);
    setSimModalOpen(false);
    setSimName('');
    setSimContact('');
    setSimMessage('');
    setSimItemsSummary('');
    setSimEstValue('450');
  };

  const handleCopyStoreLink = async () => {
    const storeUrl = `https://${activeSubdomain}`;
    try {
      await navigator.clipboard.writeText(storeUrl);
      setCopiedUrl(true);
      showToast('success', `Copied ${storeUrl} to clipboard`);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      showToast('info', `Store link: ${storeUrl}`);
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="text-xs text-slate-500">
            {outlet.name} · Beta Demo Preview · {activeSubdomain}
          </div>
          <div className="flex flex-wrap items-baseline gap-2.5 mt-0.5">
            <h1 className="text-2xl font-bold text-slate-900">
              Social Media
            </h1>
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-amber-700">
              Beta · Demo Section
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Interactive demo with sample WhatsApp, Instagram &amp; Facebook enquiries — live channel sync coming soon.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setActiveTab('broadcasts');
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 min-h-[40px] whitespace-nowrap shrink-0"
          >
            <Megaphone className="w-3.5 h-3.5" aria-hidden="true" />
            New Offer Broadcast
          </button>

          <button
            type="button"
            onClick={() => setSimModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-primary text-xs font-semibold min-h-[40px] whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Simulate Customer Message
          </button>
        </div>
      </div>

      {/* 4-Column Summary Metric Strip */}
      <section
        aria-label="Social hub performance summary"
        className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200"
      >
        <div className="p-4 space-y-1">
          <div className="text-xs text-slate-500">Connected Channels</div>
          <div className="text-xl font-bold text-slate-900 tabular-nums">
            {kpiStats.connectedCount} / 3
          </div>
          <div className="text-xs text-slate-500 truncate">
            {socialConfig?.is_whatsapp_connected
              ? `WA: ${socialConfig.whatsapp_number}`
              : 'WhatsApp disconnected'}
          </div>
        </div>

        <div className="p-4 space-y-1">
          <div className="text-xs text-slate-500">Open Sales Enquiries</div>
          <div className="text-xl font-bold text-slate-900 tabular-nums">
            {kpiStats.openEnquiries}
          </div>
          <div className="text-xs text-slate-500 tabular-nums">
            {kpiStats.convertedCount} converted to POS bills
          </div>
        </div>

        <div className="p-4 space-y-1">
          <div className="text-xs text-slate-500">Bot Auto-Replies Today</div>
          <div className="text-xl font-bold text-slate-900 tabular-nums">
            {kpiStats.botHitsToday}
          </div>
          <div className="text-xs text-slate-500">
            {autoReplyEnabled ? 'Auto-reply bot active' : 'Auto-reply paused'}
          </div>
        </div>

        <div className="p-4 space-y-1">
          <div className="text-xs text-slate-500">Offer Broadcasts Sent</div>
          <div className="text-xl font-bold text-slate-900 tabular-nums">
            {kpiStats.broadcastsCount}
          </div>
          <div className="text-xs text-slate-500 tabular-nums">
            {snapshot.customers.length} customers reachable
          </div>
        </div>
      </section>

      {/* Segmented Workspace Tab Navigation */}
      <div
        role="tablist"
        aria-label="Social Hub Sections"
        className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-xl"
      >
        {(
          [
            {
              id: 'enquiries',
              label: `Enquiries Inbox (${kpiStats.openEnquiries})`,
              icon: <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />,
            },
            {
              id: 'bot',
              label: `Bot & Auto-Reply (${botRules.filter((r) => r.is_active).length})`,
              icon: <Bot className="w-3.5 h-3.5" aria-hidden="true" />,
            },
            {
              id: 'broadcasts',
              label: `Offer Broadcasts (${broadcasts.length})`,
              icon: <Megaphone className="w-3.5 h-3.5" aria-hidden="true" />,
            },
            {
              id: 'channels',
              label: 'Channel Connections',
              icon: <Globe className="w-3.5 h-3.5" aria-hidden="true" />,
            },
          ] as { id: SocialTab; label: string; icon: React.ReactNode }[]
        ).map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors min-h-[40px] whitespace-nowrap shrink-0 ${
                isActive
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: ENQUIRIES INBOX */}
      {activeTab === 'enquiries' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Column: Enquiry List */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-3.5 border-b border-slate-100 space-y-3">
              <div className="relative">
                <Search
                  className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={enquirySearch}
                  onChange={(e) => setEnquirySearch(e.target.value)}
                  placeholder="Search customer, phone, or item..."
                  className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-slate-400 min-h-[40px]"
                />
              </div>

              <div className="flex flex-wrap gap-1">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'new', label: 'New' },
                    { id: 'quoted', label: 'Quoted' },
                    { id: 'converted', label: 'Converted' },
                    { id: 'closed', label: 'Closed' },
                  ] as { id: EnquiryFilter; label: string }[]
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setEnquiryFilter(f.id)}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      enquiryFilter === f.id
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredEnquiries.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <p className="text-sm font-medium text-slate-700">
                  No enquiries match this filter
                </p>
                <p className="text-xs text-slate-500">
                  Incoming WhatsApp and Instagram customer queries appear here with bot replies.
                </p>
                <button
                  type="button"
                  onClick={() => setSimModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-primary text-xs font-semibold min-h-[40px]"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  Simulate Incoming Message
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-[600px] overflow-y-auto">
                {filteredEnquiries.map((enq) => {
                  const isSelected = selectedEnquiry?.enquiry_id === enq.enquiry_id;
                  return (
                    <button
                      key={enq.enquiry_id}
                      type="button"
                      onClick={() => setSelectedEnquiryId(enq.enquiry_id)}
                      className={`w-full text-left p-4 transition-colors space-y-1.5 ${
                        isSelected ? 'bg-brand-soft' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900 truncate">
                          {enq.customer_name}
                        </span>
                        <span className="text-xs font-mono tabular-nums font-semibold text-slate-900 shrink-0">
                          {enq.estimated_value_inr > 0
                            ? formatInr(enq.estimated_value_inr)
                            : 'Quote'}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 text-xs text-slate-500 truncate">
                        <span>{formatChannelLabel(enq.channel)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono truncate">{enq.phone_or_handle}</span>
                        <span aria-hidden="true">·</span>
                        <span className="shrink-0">{formatTimeAgo(enq.created_at)}</span>
                      </div>

                      <p className="text-xs text-slate-700 line-clamp-2">{enq.message}</p>

                      <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px]">
                        <span
                          className={`font-semibold ${
                            enq.status === 'new'
                              ? 'text-amber-700'
                              : enq.status === 'quoted'
                                ? 'text-sky-700'
                                : enq.status === 'converted'
                                  ? 'text-emerald-700'
                                  : 'text-slate-500'
                          }`}
                        >
                          {formatStatusLabel(enq.status)}
                        </span>
                        {enq.bot_replied && (
                          <span className="text-slate-500 font-mono">Bot replied</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Column: Selected Enquiry Detail & POS Conversion */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-5">
            {!selectedEnquiry ? (
              <div className="py-16 text-center text-sm text-slate-500">
                Select an enquiry on the left to reply or load items into the POS counter.
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span>{formatChannelLabel(selectedEnquiry.channel)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{selectedEnquiry.phone_or_handle}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatTimeAgo(selectedEnquiry.created_at)}</span>
                    </div>
                    <h2 className="text-lg font-bold text-slate-900">
                      {selectedEnquiry.customer_name}
                    </h2>
                    <div className="text-xs font-semibold text-slate-700">
                      Status: {formatStatusLabel(selectedEnquiry.status)}
                      {selectedEnquiry.estimated_value_inr > 0 && (
                        <span className="font-mono tabular-nums text-slate-500 font-normal">
                          {' '}
                          · Est. Bill {formatInr(selectedEnquiry.estimated_value_inr)}
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isMutating}
                    onClick={() => void loadEnquiryIntoPos(selectedEnquiry)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-brand-primary text-xs font-semibold min-h-[42px] whitespace-nowrap shrink-0"
                  >
                    <ShoppingCart className="w-4 h-4" aria-hidden="true" />
                    Load into POS Bill
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>

                {/* Customer Message */}
                <div className="space-y-3">
                  <div>
                    <div className="text-xs font-semibold text-slate-500 mb-1">
                      Customer Message
                    </div>
                    <div className="p-3.5 rounded-lg bg-slate-50 text-sm text-slate-800 leading-relaxed">
                      {selectedEnquiry.message}
                    </div>
                  </div>

                  {selectedEnquiry.requested_items_summary && (
                    <div className="text-xs text-slate-600">
                      <span className="font-semibold text-slate-800">Detected Order Items:</span>{' '}
                      {selectedEnquiry.requested_items_summary}
                    </div>
                  )}

                  {selectedEnquiry.last_reply_text && (
                    <div>
                      <div className="text-xs font-semibold text-slate-500 mb-1">
                        {selectedEnquiry.bot_replied
                          ? 'Latest Auto-Bot / Staff Reply Sent'
                          : 'Latest Staff Reply'}
                      </div>
                      <div className="p-3.5 rounded-lg bg-emerald-50/70 text-sm text-slate-800 leading-relaxed">
                        {selectedEnquiry.last_reply_text}
                      </div>
                    </div>
                  )}
                </div>

                {/* Staff Reply Composer */}
                <div className="pt-3 border-t border-slate-100 space-y-3">
                  <label className="block space-y-1.5">
                    <span className="text-xs font-semibold text-slate-700">
                      Counter Reply / Quote Message
                    </span>
                    <textarea
                      rows={3}
                      value={replyDraft}
                      onChange={(e) => setReplyDraft(e.target.value)}
                      placeholder="Confirm cut, freshness, rate per kg, or pickup/delivery ETA..."
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-500"
                    />
                  </label>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={isMutating}
                      onClick={() =>
                        void updateSalesEnquiry({
                          enquiry_id: selectedEnquiry.enquiry_id,
                          status: 'closed',
                          reply_text: replyDraft || undefined,
                        })
                      }
                      className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 min-h-[40px]"
                    >
                      Mark Closed
                    </button>

                    <button
                      type="button"
                      disabled={isMutating || !replyDraft.trim()}
                      onClick={() =>
                        void updateSalesEnquiry({
                          enquiry_id: selectedEnquiry.enquiry_id,
                          status: 'quoted',
                          reply_text: replyDraft,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold min-h-[40px]"
                    >
                      <Send className="w-3.5 h-3.5" aria-hidden="true" />
                      Send Reply &amp; Mark Quoted
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: BOT & AUTO-REPLY RULES */}
      {activeTab === 'bot' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Global Auto-Reply & Welcome Templates */}
          <form
            onSubmit={handleSaveBotSettings}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4"
          >
            <div className="border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                24/7 Counter Auto-Reply Settings
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Instant responses when customers message on WhatsApp or Instagram.
              </p>
            </div>

            <div className="flex items-center justify-between gap-3 py-1">
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  Enable Smart Keyword Bot
                </div>
                <div className="text-xs text-slate-500">
                  Matches customer messages against keyword rules below
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={autoReplyEnabled}
                onClick={() => setAutoReplyEnabled((prev) => !prev)}
                className={`relative inline-flex h-7 w-12 shrink-0 rounded-full border-2 border-transparent transition-colors ${
                  autoReplyEnabled ? 'bg-brand-primary' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-6 w-6 rounded-full bg-white shadow transition ${
                    autoReplyEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 py-1 border-t border-slate-100 pt-3">
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  Enable WhatsApp Bill Receipts
                </div>
                <div className="text-xs text-slate-500">
                  Adds one-tap WhatsApp bill sharing on thermal receipt modal
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={sendBillOnWa}
                onClick={() => setSendBillOnWa((prev) => !prev)}
                className={`relative inline-flex h-7 w-12 shrink-0 rounded-full border-2 border-transparent transition-colors ${
                  sendBillOnWa ? 'bg-brand-primary' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-6 w-6 rounded-full bg-white shadow transition ${
                    sendBillOnWa ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <label className="block space-y-1.5 pt-2">
              <span className="text-xs font-semibold text-slate-700">
                Default Greeting / Welcome Message
              </span>
              <textarea
                rows={3}
                value={welcomeMsg}
                onChange={(e) => setWelcomeMsg(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-slate-500"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-700">
                After-Hours Away Message
              </span>
              <textarea
                rows={3}
                value={awayMsg}
                onChange={(e) => setAwayMsg(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-slate-500"
              />
            </label>

            <button
              type="submit"
              disabled={isMutating}
              className="w-full py-2.5 px-4 rounded-lg bg-brand-primary text-xs font-semibold min-h-[42px]"
            >
              {isMutating ? 'Saving...' : 'Save Bot Greetings'}
            </button>
          </form>

          {/* Right: Keyword Rules Table + Add/Edit Form */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-5">
            <div className="border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                Keyword Trigger Rules
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Comma-separated keywords trigger instant replies (e.g. mutton, rate, timing, menu).
              </p>
            </div>

            <form
              onSubmit={handleSubmitBotRule}
              className="grid grid-cols-1 sm:grid-cols-12 gap-3 bg-slate-50 p-3.5 rounded-lg"
            >
              <div className="sm:col-span-7">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">
                    Trigger Keywords
                  </span>
                  <input
                    type="text"
                    required
                    value={ruleKeyword}
                    onChange={(e) => setRuleKeyword(e.target.value)}
                    placeholder="e.g. mutton, goat, biryani cut"
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-500"
                  />
                </label>
              </div>

              <div className="sm:col-span-5">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Channel Scope</span>
                  <select
                    value={ruleChannel}
                    onChange={(e) =>
                      setRuleChannel(e.target.value as 'whatsapp' | 'instagram' | 'all')
                    }
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-500"
                  >
                    <option value="all">WhatsApp + Instagram</option>
                    <option value="whatsapp">WhatsApp Only</option>
                    <option value="instagram">Instagram DM Only</option>
                  </select>
                </label>
              </div>

              <div className="sm:col-span-12">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">
                    Automated Reply Template
                  </span>
                  <textarea
                    rows={2}
                    required
                    value={ruleReply}
                    onChange={(e) => setRuleReply(e.target.value)}
                    placeholder="Today's Tender Mutton Curry Cut is ₹860/kg (Halal). Reply with weight (500g / 1kg) to confirm."
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-500"
                  />
                </label>
              </div>

              <div className="sm:col-span-12 flex items-center justify-between gap-2">
                {editingRuleId ? (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingRuleId(undefined);
                      setRuleKeyword('');
                      setRuleReply('');
                    }}
                    className="px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900"
                  >
                    Cancel Edit
                  </button>
                ) : (
                  <span className="text-xs text-slate-500">
                    Rules are scoped strictly to {outlet.code}
                  </span>
                )}

                <button
                  type="submit"
                  disabled={isMutating}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold min-h-[38px]"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  {editingRuleId ? 'Update Rule' : 'Add Auto-Reply Rule'}
                </button>
              </div>
            </form>

            {botRules.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                No keyword rules configured yet. Add your first rule above.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {botRules.map((rule) => (
                  <div key={rule.rule_id} className="py-3.5 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-xs font-semibold text-slate-900">
                          {rule.trigger_keyword}
                        </span>
                        <span className="text-xs text-slate-400">·</span>
                        <span className="text-xs text-slate-500">
                          {formatChannelLabel(rule.channel)}
                        </span>
                      </div>

                      <div className="flex items-center gap-3 shrink-0 text-xs">
                        <span className="font-mono tabular-nums text-slate-500">
                          {rule.hits_today} hits today
                        </span>
                        <button
                          type="button"
                          onClick={() => startEditRule(rule)}
                          className="text-slate-600 hover:text-slate-900 font-medium"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleRule(rule)}
                          className={`font-semibold ${
                            rule.is_active ? 'text-emerald-700' : 'text-slate-400'
                          }`}
                        >
                          {rule.is_active ? 'Active' : 'Paused'}
                        </button>
                      </div>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {rule.reply_template}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: OFFER BROADCASTS */}
      {activeTab === 'broadcasts' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <form
            onSubmit={handleSendBroadcast}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4"
          >
            <div className="border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                Compose Offer Broadcast
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Announce fresh arrivals, weekend butcher cuts, or seasonal combos to saved buyers.
              </p>
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-700">Campaign Title</span>
              <input
                type="text"
                required
                value={brdTitle}
                onChange={(e) => setBrdTitle(e.target.value)}
                placeholder="e.g. Sunday Fresh Mutton & Nattu Kozhi Drop"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-500"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-700">Channel</span>
                <select
                  value={brdChannel}
                  onChange={(e) =>
                    setBrdChannel(e.target.value as 'whatsapp' | 'instagram' | 'both')
                  }
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-500"
                >
                  <option value="whatsapp">WhatsApp Broadcast</option>
                  <option value="instagram">Instagram Story / DM</option>
                  <option value="both">WhatsApp + Instagram</option>
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-700">Audience</span>
                <select
                  value={brdAudience}
                  onChange={(e) =>
                    setBrdAudience(e.target.value as OfferBroadcast['audience'])
                  }
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-500"
                >
                  <option value="all_customers">All Saved Customers</option>
                  <option value="khata_members">Regular Credit Customers</option>
                  <option value="recent_buyers">Recent Repeat Buyers</option>
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-700">
                  Promo Code (Optional)
                </span>
                <input
                  type="text"
                  value={brdCode}
                  onChange={(e) => setBrdCode(e.target.value)}
                  placeholder="e.g. SUNDAY50"
                  className="w-full px-3 py-2 text-sm font-mono uppercase border border-slate-300 rounded-lg focus:outline-none focus:border-slate-500"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-700">Valid Until</span>
                <input
                  type="date"
                  required
                  value={brdValidUntil}
                  onChange={(e) => setBrdValidUntil(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-slate-500"
                />
              </label>
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-700">Offer Message</span>
              <textarea
                rows={4}
                required
                value={brdBody}
                onChange={(e) => setBrdBody(e.target.value)}
                placeholder={`Fresh stock ready at ${outlet.name}. Reply with your order or show this message at the counter!`}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-500"
              />
            </label>

            <div className="flex items-center justify-between gap-2 text-xs text-slate-600 pt-1">
              <span>Estimated Reach:</span>
              <span className="font-mono tabular-nums font-bold text-slate-900">
                {Math.max(1, estimatedRecipients)} customers
              </span>
            </div>

            <button
              type="submit"
              disabled={isMutating}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-brand-primary text-xs font-semibold min-h-[42px]"
            >
              <Megaphone className="w-4 h-4" aria-hidden="true" />
              {isMutating ? 'Sending...' : 'Send Offer Broadcast'}
            </button>
          </form>

          {/* Broadcast History */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="border-b border-slate-100 pb-3 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Sent Campaign History
                </h2>
                <p className="text-xs text-slate-500">
                  Logged per outlet with audience reach and coupon codes.
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {broadcasts.length} sent
              </span>
            </div>

            {broadcasts.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500">
                No broadcasts sent from {outlet.name} yet. Compose your first campaign on the left.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {broadcasts.map((brd) => (
                  <div key={brd.broadcast_id} className="py-4 space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">{brd.title}</h3>
                        <div className="text-xs text-slate-500 flex flex-wrap items-center gap-1.5 mt-0.5">
                          <span>{formatChannelLabel(brd.channel)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatAudienceLabel(brd.audience)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {brd.recipient_count} recipients
                          </span>
                        </div>
                      </div>

                      <div className="text-right text-xs font-mono text-slate-500 shrink-0">
                        {brd.discount_code && (
                          <div className="font-semibold text-emerald-700">
                            Code: {brd.discount_code}
                          </div>
                        )}
                        <div>Valid till {brd.valid_until}</div>
                      </div>
                    </div>

                    <p className="text-xs text-slate-700 bg-slate-50 p-3 rounded-lg leading-relaxed">
                      {brd.message_body}
                    </p>

                    <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                      <Clock className="w-3 h-3" aria-hidden="true" />
                      <span>
                        Sent by {brd.sent_by_name} · {formatTimeAgo(brd.sent_at)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: CHANNEL CONNECTIONS */}
      {activeTab === 'channels' && (
        <form
          onSubmit={handleSaveChannelConfig}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-6 max-w-4xl"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                WhatsApp Business &amp; Social Channel Setup
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Configure official contact handles linked to {outlet.name} ({outlet.code}).
              </p>
            </div>

            <button
              type="button"
              onClick={() => void handleCopyStoreLink()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 min-h-[38px]"
            >
              {copiedUrl ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{copiedUrl ? 'Copied Store URL' : `Copy ${activeSubdomain}`}</span>
            </button>
          </div>

          <div className="flex items-center justify-between gap-4 p-4 rounded-xl bg-slate-50">
            <div className="flex items-center gap-3">
              <Phone className="w-5 h-5 text-emerald-600 shrink-0" aria-hidden="true" />
              <div>
                <div className="text-sm font-bold text-slate-900">
                  WhatsApp Business Cloud Connection
                </div>
                <div className="text-xs text-slate-500">
                  Enables incoming WhatsApp order capture, bot replies &amp; receipt sharing
                </div>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={waConnected}
              onClick={() => setWaConnected((prev) => !prev)}
              className={`relative inline-flex h-7 w-12 shrink-0 rounded-full border-2 border-transparent transition-colors ${
                waConnected ? 'bg-brand-primary' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-6 w-6 rounded-full bg-white shadow transition ${
                  waConnected ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-700">
                WhatsApp Business Number
              </span>
              <input
                type="text"
                required
                value={waNumber}
                onChange={(e) => setWaNumber(e.target.value)}
                placeholder="+91 98400 00000"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-slate-500"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-700">
                WhatsApp Verified Display Name
              </span>
              <input
                type="text"
                required
                value={waDisplayName}
                onChange={(e) => setWaDisplayName(e.target.value)}
                placeholder={outlet.name}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-500"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                <Instagram className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                Instagram Handle
              </span>
              <input
                type="text"
                value={igHandle}
                onChange={(e) => setIgHandle(e.target.value)}
                placeholder="@yourshop.chennai"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-slate-500"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                <Facebook className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                Facebook Page Name
              </span>
              <input
                type="text"
                value={fbPage}
                onChange={(e) => setFbPage(e.target.value)}
                placeholder="Shop Official Page"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-500"
              />
            </label>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={isMutating}
              className="px-5 py-2.5 rounded-lg bg-brand-primary text-xs font-semibold min-h-[42px]"
            >
              {isMutating ? 'Saving...' : 'Save Channel Connections'}
            </button>
          </div>
        </form>
      )}

      {/* SIMULATE CUSTOMER ENQUIRY MODAL */}
      {simModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="sim-enquiry-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
        >
          <form
            onSubmit={handleSimulateEnquiry}
            className="w-full max-w-lg bg-white rounded-xl border border-slate-200 shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 id="sim-enquiry-title" className="text-base font-bold text-slate-900">
                  Simulate Incoming Customer Enquiry
                </h2>
                <p className="text-xs text-slate-500">
                  Tests live keyword matching against active Bot Rules for {outlet.name}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSimModalOpen(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Customer Name</span>
                <input
                  type="text"
                  required
                  value={simName}
                  onChange={(e) => setSimName(e.target.value)}
                  placeholder="e.g. Karthik Raja"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">
                  Phone or Social Handle
                </span>
                <input
                  type="text"
                  required
                  value={simContact}
                  onChange={(e) => setSimContact(e.target.value)}
                  placeholder="+91 98405 11223 or @karthik"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Channel</span>
                <select
                  value={simChannel}
                  onChange={(e) => setSimChannel(e.target.value as SocialChannel)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                >
                  <option value="whatsapp">WhatsApp</option>
                  <option value="instagram">Instagram DM</option>
                  <option value="facebook">Facebook Messenger</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">
                  Estimated Order Value (₹)
                </span>
                <input
                  type="number"
                  min={0}
                  value={simEstValue}
                  onChange={(e) => setSimEstValue(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Customer Message</span>
              <textarea
                rows={3}
                required
                value={simMessage}
                onChange={(e) => setSimMessage(e.target.value)}
                placeholder="Hi, what is today's mutton curry cut rate? Need 1kg halal cut by 11 AM."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">
                Requested Items Summary (Optional)
              </span>
              <input
                type="text"
                value={simItemsSummary}
                onChange={(e) => setSimItemsSummary(e.target.value)}
                placeholder="e.g. Tender Mutton Curry Cut 1 kg"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSimModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 min-h-[40px]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isMutating}
                className="px-4 py-2 rounded-lg bg-brand-primary text-xs font-semibold min-h-[40px]"
              >
                {isMutating ? 'Processing...' : 'Receive & Run Bot'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
