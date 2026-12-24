import { requireTeamSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { MSG_COLUMNS } from "@/lib/chat";
import { ChatApp, type Conversation, type ChatMessage, type Person, type CompanyBadge } from "@/components/communication/chat-app";

export const metadata = { title: "Group chat" };

/** Venture staff's chat: their company's group, shared with Dechipher HR and leadership. */
export default async function TeamChat({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const s = await requireTeamSession();
  if (s.employee.employment_status === "suspended") return <p className="text-[13px] text-muted">Group chat is not available while your account is suspended.</p>;
  const { c } = await searchParams;
  const supabase = await createClient();
  const [{ data: convs }, { data: colleagues }] = await Promise.all([
    supabase.rpc("my_conversations"),
    supabase.from("employees").select("id,first_name,last_name,job_title,avatar_url,last_seen_at").eq("company_id", s.company.id).neq("employment_status", "exited").order("first_name"),
  ]);
  const list = (convs ?? []) as Conversation[];
  const { data: groups } = await supabase.from("conversations").select("id, company:companies(name,logo_url,brand_color,is_home)").eq("kind", "company");
  const companyLogos = Object.fromEntries((groups ?? []).filter((g) => g.company).map((g) => [g.id, g.company as unknown as CompanyBadge]));
  // With a single group, open it straight away
  const active = (c && /^[0-9a-f-]{36}$/.test(c) ? list.find((x) => x.id === c) : list.length === 1 ? list[0] : null) ?? null;

  let messages: ChatMessage[] = [];
  let names: Person[] = [];
  let reads: Record<string, string> = {};
  if (active) {
    const [{ data: msgs }, { data: posters }, { data: mem }] = await Promise.all([
      supabase.from("messages").select(MSG_COLUMNS).eq("conversation_id", active.id).order("created_at", { ascending: false }).limit(80),
      supabase.rpc("conversation_people", { p_conv: active.id }),
      supabase.from("conversation_members").select("employee_id,last_read_at").eq("conversation_id", active.id),
    ]);
    reads = Object.fromEntries((mem ?? []).map((m) => [m.employee_id, m.last_read_at]));
    messages = ((msgs ?? []) as ChatMessage[]).reverse();
    names = ((posters ?? []) as { id: string; first_name: string; last_name: string; job_title: string | null; avatar_url: string | null }[]).map((p) => ({ id: p.id, name: `${p.first_name} ${p.last_name}`, first_name: p.first_name, job_title: p.job_title, avatar_url: p.avatar_url, department: null }));
    await supabase.rpc("mark_conversation_read", { p_conv: active.id });
  }
  const people: Person[] = (colleagues ?? []).map((p) => ({ id: p.id, name: `${p.first_name} ${p.last_name}`, first_name: p.first_name, job_title: p.job_title, avatar_url: p.avatar_url, department: null, last_seen_at: p.last_seen_at }));

  return (
    <ChatApp me={s.employee.id} conversations={list} active={active} initialMessages={messages} members={[]} people={people} names={names}
      basePath="/team/chat" companyLogos={companyLogos} reads={reads} canStart={false} title="Group chat"
      frameClassName="flex h-[calc(100dvh-12.5rem)] min-h-[440px] overflow-hidden rounded-xl border border-line bg-white" />
  );
}
