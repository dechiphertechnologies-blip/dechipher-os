import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { MSG_COLUMNS } from "@/lib/chat";
import { ChatApp, type Conversation, type ChatMessage, type Person, type CompanyBadge, type DeskSetup } from "@/components/communication/chat-app";

export const metadata = { title: "Communication" };

export default async function Communication({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const s = await requireSession();
  const { c } = await searchParams;
  const supabase = await createClient();
  await supabase.rpc("ensure_channels");
  const [{ data: convs }, { data: people }] = await Promise.all([
    supabase.rpc("my_conversations"),
    supabase.from("employees").select("id,first_name,last_name,job_title,avatar_url,last_seen_at, department:departments!employees_department_id_fkey(name)").eq("company_id", s.company.id).neq("employment_status", "exited").order("first_name"),
  ]);
  const list = (convs ?? []) as Conversation[];
  const [{ data: groups }, { data: speakFor }, { data: depts }, { data: deskRows }] = await Promise.all([
    supabase.from("conversations").select("id, company:companies(name,logo_url,brand_color,is_home)").eq("kind", "company"),
    supabase.rpc("my_desk_departments"),
    supabase.from("home_departments").select("id,name").eq("is_active", true).order("name"),
    supabase.from("conversations").select("id,department_id,counterpart_department_id").eq("kind", "desk"),
  ]);
  const desk: DeskSetup = {
    speakFor: ((speakFor ?? []) as unknown as string[]),
    departments: (depts ?? []) as { id: string; name: string }[],
    desks: Object.fromEntries((deskRows ?? []).map((d) => [d.id, { department_id: d.department_id!, counterpart_department_id: d.counterpart_department_id }])),
  };
  const companyLogos = Object.fromEntries((groups ?? []).filter((g) => g.company).map((g) => [g.id, g.company as unknown as CompanyBadge]));
  const active = c && /^[0-9a-f-]{36}$/.test(c) ? list.find((x) => x.id === c) ?? null : null;

  let messages: ChatMessage[] = [];
  let members: string[] = [];
  let names: Person[] = [];
  let reads: Record<string, string> = {};
  if (active) {
    const [{ data: msgs }, { data: mem }, { data: posters }] = await Promise.all([
      supabase.from("messages").select(MSG_COLUMNS).eq("conversation_id", active.id).order("created_at", { ascending: false }).limit(80),
      supabase.from("conversation_members").select("employee_id,last_read_at").eq("conversation_id", active.id),
      // a venture's company group has posters from outside Dechipher's directory
      active.kind === "company" ? supabase.rpc("conversation_people", { p_conv: active.id }) : Promise.resolve({ data: [] as { id: string; first_name: string; last_name: string; job_title: string | null; avatar_url: string | null }[] }),
    ]);
    names = ((posters ?? []) as { id: string; first_name: string; last_name: string; job_title: string | null; avatar_url: string | null }[]).map((p) => ({ id: p.id, name: `${p.first_name} ${p.last_name}`, first_name: p.first_name, job_title: p.job_title, avatar_url: p.avatar_url, department: null }));
    messages = ((msgs ?? []) as ChatMessage[]).reverse();
    members = (mem ?? []).map((m) => m.employee_id);
    reads = Object.fromEntries((mem ?? []).map((m) => [m.employee_id, m.last_read_at]));
    await supabase.rpc("mark_conversation_read", { p_conv: active.id });
  }
  const directory: Person[] = (people ?? []).map((p) => ({
    id: p.id, name: `${p.first_name} ${p.last_name}`, first_name: p.first_name, job_title: p.job_title, avatar_url: p.avatar_url,
    department: (p.department as unknown as { name: string } | null)?.name ?? null, last_seen_at: p.last_seen_at,
  }));

  return <ChatApp me={s.employee.id} conversations={list} active={active} initialMessages={messages} members={members} people={directory} names={names} companyLogos={companyLogos} desk={desk} reads={reads} />;
}
