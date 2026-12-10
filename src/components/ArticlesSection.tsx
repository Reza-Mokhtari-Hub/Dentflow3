import React, { useState } from "react";
import DOMPurify from "dompurify";
import { Clock, BookOpen, ArrowLeft, Search } from "lucide-react";
import type { BlogPost } from "../types/clinic";
import ImageWithFallback from "./ui/ImageWithFallback";
import Modal from "./ui/Modal";

interface ArticlesSectionProps {
  posts: BlogPost[];
}

export default function ArticlesSection({ posts }: ArticlesSectionProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>("همه");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [activePost, setActivePost] = useState<BlogPost | null>(null);

  const visiblePosts = posts.filter((p) => !p.status || p.status === "published");
  const categories = ["همه", ...Array.from(new Set(visiblePosts.map((p) => p.category).filter(Boolean)))];
  const filtered = visiblePosts.filter((p) => {
    const matchCategory = selectedCategory === "همه" || p.category === selectedCategory;
    if (!matchCategory) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      p.title.toLowerCase().includes(q) ||
      p.excerpt.toLowerCase().includes(q) ||
      (p.tags || []).some((t) => t.toLowerCase().includes(q))
    );
  });

  const sanitizedContent = activePost?.content
    ? DOMPurify.sanitize(activePost.content, { USE_PROFILES: { html: true } })
    : "";

  return (
    <section
      id="articles"
      className="py-16 sm:py-24 border-b border-slate-200/70 dark:border-slate-800/80"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 text-right">
          <div className="space-y-2 max-w-2xl">
            <span className="text-xs font-extrabold text-teal-700 dark:text-teal-400">
              دانشنامه سلامت دهان و دندان
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
              مقالات علمی و راهنمای مراقبت‌های درمانی
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              پاسخ به پرسش‌های پرتکرار و نکات علمی پیش و پس از درمان‌های دندانپزشکی.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="relative w-full sm:w-56">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-3 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="جستجوی مقاله یا برچسب..."
                aria-label="جستجوی مقاله"
                className="w-full pr-9 pl-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-100"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors ${
                    selectedCategory === cat
                      ? "bg-teal-700 text-white border-teal-700"
                      : "bg-white dark:bg-[#121c20] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:border-teal-600"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((post) => (
            <article
              key={post.id}
              className="bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden flex flex-col justify-between text-right"
            >
              <div>
                <div className="aspect-[16/9] bg-slate-100 dark:bg-slate-900 overflow-hidden">
                  <ImageWithFallback
                    src={post.imageUrl}
                    fallbackSrc="/images/service-cosmetic-implant.jpg"
                    alt={post.title}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-5 space-y-3">
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    <span className="text-teal-700 dark:text-teal-400">{post.category}</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      {post.readTime}
                    </span>
                  </div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white leading-snug">
                    {post.title}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3">
                    {post.excerpt}
                  </p>
                  {post.tags && post.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {post.tags.slice(0, 3).map((tag, idx) => (
                        <span
                          key={idx}
                          className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-400">{post.date}</span>
                <button
                  type="button"
                  onClick={() => setActivePost(post)}
                  className="text-xs font-extrabold text-teal-700 dark:text-teal-400 hover:underline inline-flex items-center gap-1"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>مطالعه مقاله</span>
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
              </div>
            </article>
          ))}
        </div>
      </div>

      <Modal
        open={Boolean(activePost)}
        onClose={() => setActivePost(null)}
        title={activePost?.seoTitle || activePost?.title}
        subtitle={activePost ? `${activePost.category} • ${activePost.date} • ${activePost.readTime}` : ""}
        maxWidthClass="max-w-3xl"
      >
        {activePost && (
          <div className="space-y-5 text-right">
            <div className="aspect-[16/9] rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-900">
              <ImageWithFallback
                src={activePost.imageUrl}
                fallbackSrc="/images/service-cosmetic-implant.jpg"
                alt={activePost.title}
                className="w-full h-full object-cover"
              />
            </div>
            {activePost.seoDescription && (
              <p className="text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/60 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                {activePost.seoDescription}
              </p>
            )}
            <div
              className="article-prose text-sm text-slate-700 dark:text-slate-200 leading-relaxed"
              dangerouslySetInnerHTML={{ __html: sanitizedContent }}
            />
          </div>
        )}
      </Modal>
    </section>
  );
}

