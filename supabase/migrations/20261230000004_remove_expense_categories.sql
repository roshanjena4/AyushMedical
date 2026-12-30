-- Remove Salary, Transport and Tea/Food from the expense categories.
-- A category that already has expenses is hidden instead, so past entries and reports stay correct.
update public.expense_categories c set is_active = false
where c.name in ('Salary', 'Transport', 'Tea/Food')
  and exists (select 1 from public.expenses e where e.category_id = c.id);

delete from public.expense_categories c
where c.name in ('Salary', 'Transport', 'Tea/Food')
  and not exists (select 1 from public.expenses e where e.category_id = c.id);
