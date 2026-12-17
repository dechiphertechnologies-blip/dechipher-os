-- Expense claims carry the account the claimant wants to be paid into.
-- Required on every new claim; claims made before this change are left as they were.
alter table public.expense_claims
  add column bank_name text check (bank_name is null or length(btrim(bank_name)) between 2 and 80),
  add column bank_account_no text check (bank_account_no is null or bank_account_no ~ '^[0-9]{10}$'),
  add column bank_account_name text check (bank_account_name is null or length(btrim(bank_account_name)) between 2 and 120);

comment on column public.expense_claims.bank_account_no is '10-digit NUBAN account number the claim is paid into';

create or replace function public.expense_claims_require_bank() returns trigger
language plpgsql set search_path = public as $$
begin
  if coalesce(btrim(new.bank_name), '') = '' or new.bank_account_no is null or coalesce(btrim(new.bank_account_name), '') = '' then
    raise exception 'Enter the bank, account number and account name to be paid into';
  end if;
  return new;
end $$;
create trigger expense_claims_require_bank before insert on public.expense_claims
  for each row execute function public.expense_claims_require_bank();
