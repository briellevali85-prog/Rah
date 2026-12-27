export const reviews = [
  {
    id: 1,
    title: "Excellent Service!",
    content: "RIHLA has completely changed my experience with delivery services. My package arrived much earlier than expected, and everything was in perfect condition. Their speed and professionalism are impressive. I'll definitely be using them again.",
    author: "Jafar Rasheed",
    role: "Social worker making impact in Libya",
    location: "Libya",
    imageSeed: "jafar-rasheed",
    image: "/images/reviews/jafar-rasheed.webp",
    rating: 5,
    category: "fast-delivery",
    verified: true,
    date: "2024-11-15"
  },
  {
    id: 2,
    title: "Safe and Reliable Delivery",
    content: "I was initially worried about sending some delicate items over a long distance, but RIHLA handled everything perfectly. The package arrived safely, without a single scratch or damage. You can trust them with your deliveries!",
    author: "Hannah",
    role: "RIHLA satisfied customer",
    location: "",
    imageSeed: "hannah-customer",
    image: "/images/reviews/hannah-customer.webp",
    rating: 5,
    category: "safe-handling",
    verified: true,
    date: "2024-10-22"
  },
  {
    id: 3,
    title: "Fast and Efficient",
    content: "One thing I love about RIHLA is their speed. They don't waste time, and their delivery process is incredibly efficient. From pickup to final delivery, everything was smooth and well coordinated. Highly recommended!",
    author: "Salma",
    role: "Business owner in Tripoli, Libya",
    location: "Tripoli, Libya",
    imageSeed: "salma-business",
    image: "/images/reviews/salma-business.webp",
    rating: 5,
    category: "fast-delivery",
    verified: true,
    date: "2024-10-08"
  },
  {
    id: 4,
    title: "Professional Customer Service",
    content: "RIHLA offers more than just delivery. Their customer service is excellent, and they keep you informed throughout the entire process. I always knew where my package was and when to expect it. Very professional team!",
    author: "Ismaila Jessica",
    role: "RIHLA satisfied customer",
    location: "",
    imageSeed: "ismaila-jessica",
    image: "/images/reviews/ismaila-jessica.webp",
    rating: 5,
    category: "customer-service",
    verified: true,
    date: "2024-09-30"
  },
  {
    id: 5,
    title: "My Go-To Logistics Company",
    content: "I've used several logistics companies, but RIHLA stands out. Their attention to detail, timely deliveries, and careful handling of goods make them exceptional. My items always arrive in the same condition they were sent.",
    author: "Peter",
    role: "RIHLA satisfied customer",
    location: "",
    imageSeed: "peter-customer",
    image: "/images/reviews/peter-customer.webp",
    rating: 5,
    category: "safe-handling",
    verified: false,
    date: "2024-09-12"
  },
  {
    id: 6,
    title: "Impressive International Delivery",
    content: "I needed to send a package internationally and RIHLA made the entire process stress-free. Everything was properly coordinated, communication was clear, and my package arrived safely. I'll certainly be using their services again.",
    author: "Sulaiman Ahmed",
    role: "Business owner in Saudi Arabia",
    location: "Saudi Arabia",
    imageSeed: "sulaiman-ahmed",
    image: "/images/reviews/sulaiman-ahmed.webp",
    rating: 5,
    category: "international",
    verified: true,
    date: "2024-08-25"
  },
  {
    id: 7,
    title: "Excellent Handling of Goods",
    content: "What impressed me most about RIHLA was how carefully they handled my goods. Everything arrived intact, properly handled, and on schedule. It's reassuring to find a logistics company that genuinely cares about customers' packages.",
    author: "Amelia Patterson",
    role: "RIHLA satisfied Customer",
    location: "",
    imageSeed: "amelia-patterson",
    image: "/images/reviews/amelia-patterson.webp",
    rating: 5,
    category: "safe-handling",
    verified: true,
    date: "2024-08-10"
  },
  {
    id: 8,
    title: "Dependable Business Partner",
    content: "As a business owner, timely deliveries are very important to me. RIHLA has been a dependable logistics partner, helping ensure that goods get to their destinations efficiently and in excellent condition. Their consistency is outstanding.",
    author: "Patesh Abhijit",
    role: "Business owner in India",
    location: "India",
    imageSeed: "patesh-abhijit",
    image: "/images/reviews/patesh-abhijit.webp",
    rating: 5,
    category: "fast-delivery",
    verified: true,
    date: "2024-07-28"
  },
  {
    id: 9,
    title: "Stress-Free Delivery Experience",
    content: "Sending packages has never been this easy! RIHLA made the whole experience simple, from booking to delivery. No unnecessary delays, no damaged goods, just excellent service. I appreciate their commitment to customer satisfaction.",
    author: "Anonymous",
    role: "Satisfied RIHLA customer",
    location: "",
    imageSeed: "anonymous-customer",
    image: "/images/reviews/anonymous-customer.webp",
    rating: 5,
    category: "customer-service",
    verified: false,
    date: "2024-07-15"
  },
  {
    id: 10,
    title: "Highly Recommended!",
    content: "RIHLA is a logistics company that understands what customers need: speed, safety, reliability, and professionalism. Every delivery experience has been excellent. If you're looking for a company that treats your goods with care, RIHLA is worth considering!",
    author: "Bilal Nader",
    role: "Business owner in London, United Kingdom",
    location: "London, UK",
    imageSeed: "bilal-nader",
    image: "/images/reviews/bilal-nader.webp",
    rating: 5,
    category: "international",
    verified: true,
    date: "2024-07-01"
  }
];

export const getReviewImageUrl = (review, width = 400, height = 400) => {
  // Use picsum.photos with people-focused seeds for immediate working images
  const seed = review.imageSeed || "person";
  return `https://picsum.photos/seed/${seed}/${width}/${height}`;
};

export const categories = [
  { id: "all", label: "All Reviews" },
  { id: "fast-delivery", label: "Fast Delivery" },
  { id: "safe-handling", label: "Safe Handling" },
  { id: "customer-service", label: "Customer Service" },
  { id: "international", label: "International" }
];