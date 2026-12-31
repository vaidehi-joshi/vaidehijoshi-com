/** The resume, hung as an exhibition. Facts come from the resume; only the painting titles are invented. */
export interface Work { id: string; painting: string; after: string; org: string; role: string; dates: string; place?: string; stat?: [string, string]; medium: string; notes: string[]; /** Public repository, if there is one. */ source?: string }
export const jobs: Work[] = [
  { id: "realfast", painting: "The Morning Briefing", after: "Sonia Delaunay", org: "Realfast", role: "Forward Deployed Engineer", dates: "Apr 2026 – Present", place: "Remote", stat: ["4", "data sources, one pipeline"], medium: "Google ADK, PostgreSQL, BigQuery, Cloud Run Jobs, Terraform, Ruby on Rails",
    notes: ["Built and deployed a production multi-agent AI system that automates investment research.", "Portfolio managers get daily news digests, ask questions and request company briefs as PDFs, all inside Slack.", "Brought PitchBook, Meltwater, PostgreSQL and BigQuery into one retrieval pipeline.", "Deployed it on Google Cloud, with automated testing."] },
  { id: "neoscale", painting: "Nine Good Girls, One Upload", after: "Andy Warhol", org: "Neoscale", role: "Software Developer", dates: "Nov 2025 – Apr 2026", place: "Remote", medium: "Next.js Workflows, Supabase Storage, Gemini Nano Banana v2",
    notes: ["Designed and deployed an AI image pipeline that turns a single picture into variations from several angles.", "It powers an iOS app published on the App Store.", "Built the workflow layer around it, with automated retries, queueing and observability, so slow image jobs can fail and recover safely."] },
  { id: "intrax", painting: "No Engineer Required", after: "Henri Matisse", org: "Intrax", role: "Software Engineer", dates: "Aug 2024 – Oct 2025", place: "San Francisco, CA", stat: ["93%", "shorter lead time"], medium: "React, Java, Next.js, TypeScript, CI/CD",
    notes: ["Built a self-service promo code system. Codes used to need an engineer; now lead time is down by over 93%.", "Led the local development and CI/CD setup, which saves 2–3 hours on every ticket.", "Delivered more than 30 features and built a CRM system."] },
  { id: "neoscale-intern", painting: "Everyone Is Free at Three", after: "Piet Mondrian", org: "Neoscale", role: "Software Development Intern", dates: "Jun 2023 – Aug 2023", place: "Remote", stat: ["25%", "faster data retrieval"], medium: "tRPC, Next.js, Node.js, TypeScript, MySQL, DynamoDB",
    notes: ["Built the entire serverless backend for a meeting scheduler.", "Made a URL shortener perform 20% better.", "Sped up data retrieval by 25% on a backend project by combining MySQL and DynamoDB."] },
  { id: "walmart", painting: "The Great Wave off Pharmacy", after: "Katsushika Hokusai", org: "Walmart Global Tech", role: "Software Developer II", dates: "Aug 2020 – Aug 2022", place: "Bangalore, India", stat: ["$65M", "increase in revenue"], medium: "Java, Spring Boot, Spark, Hive, JUnit, Mockito, Cucumber",
    notes: ["Integrated a third-party API that calculates drug prices dynamically, for a $65M increase in overall revenue.", "Built and ran more than 30 REST APIs, end to end, for the Walmart Pharmacy Platform.", "Optimized a download service covering 3 million invoices, using Spark and Hive.", "Improved test coverage by 60%."] },
  { id: "optimum", painting: "Ninety-Six Percent Sure", after: "René Magritte", org: "Optimum Data Analytics", role: "Software Developer", dates: "Jul 2019 – Jul 2020", place: "Pune, India", stat: ["96%", "model accuracy"], medium: "BERT, Python, Flask, Next.js, Selenium",
    notes: ["Put machine learning services into production using BERT, with 96% accuracy.", "Built the interface where people upload and read reviews. Engagement went up 40%.", "Raised automated test coverage by 30%."] },
  { id: "walmart-intern", painting: "Somewhere to Put the Servers", after: "an ordnance survey map", org: "Walmart Global Tech", role: "Software Development Intern", dates: "May 2019 – Jul 2019", place: "Bangalore, India", stat: ["30%", "better site allocation"], medium: "Python, R, SQL",
    notes: ["Built a machine learning tool that improved data center location allocation by 30%.", "Improved the response time of a critical API by 65%.", "Made database queries perform 40% better by normalizing the schema and rewriting repositories."] },
];
export const projects: Work[] = [
  { id: "shorts", painting: "The Treachery of Uploads", after: "René Magritte", org: "YouTube Shorts Pipeline", role: "Personal project", dates: "Oct 2026 – Nov 2026", medium: "Python, React, TypeScript, Remotion, LLMs, Cloudflare Workers AI",
    notes: ["Takes any topic, researches it, writes the script, makes the visuals and voiceover, adds captions and music, and uploads the video to YouTube.", "I built the React video renderer and an LLM step that checks the facts.", "I rebuilt topic discovery across Google News, Reddit and RSS, and added free image generation.", "I built an LLM agent that turns email feedback into tested, automatically merged improvements."]},
  { id: "clothverse", painting: "Thirteen Threads", after: "Anni Albers", org: "Clothverse", role: "Personal project", dates: "Dec 2023 – Mar 2024", stat: ["13", "microservices"], medium: "Kafka, Node.js, Spring Boot, React, Redis, MongoDB, MySQL",
    notes: ["Designed a distributed shop from 13 separate microservices behind one API gateway.", "Used Kafka so the services can talk without waiting for each other.", "Cached the product catalog in Redis, cutting responses from 500 ms to 200 ms."] },
  { id: "chores", painting: "Still Life with Someone Else's Dishes", after: "Giorgio Morandi", org: "Chore Tracker", role: "Personal project", dates: "Nov 2023 – Feb 2024", medium: "Next.js, Supabase, SQL, Vercel", notes: ["An app for keeping track of who does which chores.", "Designed the interface and the SQL database behind it, and hosted it on Vercel."], source: "https://github.com/vaidehi-joshi/chore-tracker" },
  { id: "garage", painting: "Garage, 11 p.m.", after: "Edward Hopper", org: "Garage Door Automation", role: "Personal project", dates: "Aug 2023 – Dec 2023", medium: "ESP32, Raspberry Pi, Home Assistant", notes: ["Built the hardware and software to automate a Chamberlain garage door with open-source tools.", "Connected it to Home Assistant, which opens it up to more than 3,000 plugins."] },
];
/** What the bits spell in the middle of the gallery: oldest first, ending on now. */
export const highlights: { big: string; head: string; body: string }[] = [
  { big: "$65M", head: "more revenue at Walmart", body: "I integrated an API that works out drug prices as they change." },
  { big: "13", head: "microservices in Clothverse", body: "I designed an online shop as 13 separate services, with Kafka carrying the messages." },
  { big: "93%", head: "shorter lead time at Intrax", body: "I built a self-service promo code system, so nobody has to wait for an engineer." },
  { big: "AI", head: "doing investment research at Realfast", body: "I built the multi-agent system. Portfolio managers just ask it questions in Slack." },
];
export const works = [...jobs, ...projects];
export const artist = {
  study: [["San Jose State University", "Master of Science, Computer Science", "2022 – 2024"], ["Cummins College of Engineering, India", "Bachelor of Technology, Computer Engineering", "2016 – 2020"]],
  portrait: "Portrait of the Artist, Still Compiling",
  skills: "Java, Python, Go, JavaScript, TypeScript, C, C++, SQL, React, Node.js, Spring Boot, Spark, Kafka, TensorFlow, AWS, Google Cloud, Azure, Docker, Linux",
  awards: ["AWS Certified Developer – Associate, 2024", "Grace Hopper Celebration Scholarship, 2023"],
};
