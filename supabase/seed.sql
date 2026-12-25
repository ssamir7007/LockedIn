-- Stable IDs are the only resource references future AI output may use.
insert into public.resources (id, title, url, type, field, difficulty, cost) values
('00000000-0000-4000-8000-000000000001', 'NeetCode 150', 'https://neetcode.io/practice', 'practice', 'swe', 'intermediate', 'free'),
('00000000-0000-4000-8000-000000000002', 'CS50x', 'https://cs50.harvard.edu/x/', 'course', 'undecided', 'beginner', 'free'),
('00000000-0000-4000-8000-000000000003', 'MIT OpenCourseWare', 'https://ocw.mit.edu/', 'course', 'undecided', 'intermediate', 'free'),
('00000000-0000-4000-8000-000000000004', 'Cracking the Coding Interview', 'https://www.crackingthecodinginterview.com/', 'book', 'swe', 'intermediate', 'paid'),
('00000000-0000-4000-8000-000000000005', 'roadmap.sh', 'https://roadmap.sh/', 'roadmap', 'undecided', 'beginner', 'freemium'),
('00000000-0000-4000-8000-000000000006', 'Hugging Face LLM Course', 'https://huggingface.co/learn/llm-course/chapter1/1', 'course', 'ml_ai', 'intermediate', 'free'),
('00000000-0000-4000-8000-000000000007', 'PortSwigger Web Security Academy', 'https://portswigger.net/web-security', 'practice', 'security', 'beginner', 'free'),
('00000000-0000-4000-8000-000000000008', 'Kaggle Learn Python', 'https://www.kaggle.com/learn/python/', 'course', 'data', 'beginner', 'free'),
('00000000-0000-4000-8000-000000000009', 'Ethereum Developer Documentation', 'https://ethereum.org/developers/docs/', 'article', 'web3', 'beginner', 'free'),
('00000000-0000-4000-8000-000000000010', 'BLS: Software Developer Careers', 'https://www.bls.gov/ooh/computer-and-information-technology/software-developers.htm', 'article', 'swe', 'beginner', 'free'),
('00000000-0000-4000-8000-000000000011', 'BLS: Data Scientist Careers', 'https://www.bls.gov/ooh/math/data-scientists.htm', 'article', 'data', 'beginner', 'free'),
('00000000-0000-4000-8000-000000000012', 'BLS: Information Security Analyst Careers', 'https://www.bls.gov/ooh/computer-and-information-technology/information-security-analysts.htm', 'article', 'security', 'beginner', 'free'),
('00000000-0000-4000-8000-000000000013', 'BLS: Computer Research Scientist Careers', 'https://www.bls.gov/ooh/computer-and-information-technology/computer-and-information-research-scientists.htm', 'article', 'ml_ai', 'beginner', 'free')
on conflict (id) do update set title = excluded.title, url = excluded.url,
  type = excluded.type, field = excluded.field, difficulty = excluded.difficulty, cost = excluded.cost;
