-- Reviewed career references. Stable IDs also identify dated wage benchmarks in src/lib/exploration.ts.
insert into public.resources (id,title,url,type,field,difficulty,cost) values
('00000000-0000-4000-8000-000000000010', 'BLS: Software Developer Careers', 'https://www.bls.gov/ooh/computer-and-information-technology/software-developers.htm', 'article', 'swe', 'beginner', 'free'),
('00000000-0000-4000-8000-000000000011', 'BLS: Data Scientist Careers', 'https://www.bls.gov/ooh/math/data-scientists.htm', 'article', 'data', 'beginner', 'free'),
('00000000-0000-4000-8000-000000000012', 'BLS: Information Security Analyst Careers', 'https://www.bls.gov/ooh/computer-and-information-technology/information-security-analysts.htm', 'article', 'security', 'beginner', 'free'),
('00000000-0000-4000-8000-000000000013', 'BLS: Computer Research Scientist Careers', 'https://www.bls.gov/ooh/computer-and-information-technology/computer-and-information-research-scientists.htm', 'article', 'ml_ai', 'beginner', 'free')
on conflict(id) do update set title=excluded.title,url=excluded.url,type=excluded.type,field=excluded.field,difficulty=excluded.difficulty,cost=excluded.cost;
