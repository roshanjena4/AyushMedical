-- Private bucket for bill images. The app compresses photos to about 200 KB;
-- the 1 MB limit is a safety net that protects the free 1 GB storage.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('bill-images', 'bill-images', false, 1048576, array['image/jpeg', 'image/png', 'image/webp']);

create policy bill_images_owner_all on storage.objects for all to authenticated
  using (bucket_id = 'bill-images' and (select public.is_owner()))
  with check (bucket_id = 'bill-images' and (select public.is_owner()));

-- Live sync between website and phone.
alter publication supabase_realtime add table
  public.shop_settings, public.daily_sales, public.expense_categories, public.expenses,
  public.agencies, public.purchases, public.agency_payments, public.bill_images;
