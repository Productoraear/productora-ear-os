import React from 'react';
import { notFound } from 'next/navigation';
import { Metadata } from 'next';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { getPostBySlug } from '@/lib/mdx';
import { SceneRule } from '@/components/home/SceneDirectorProvider';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPostBySlug(slug);

  if (post) {
    return {
      title: `${post.meta.title} | Productora EAR`,
      description: post.meta.description,
      alternates: {
        canonical: `/blog/${slug}`,
      },
    };
  }

  return {
    title: `Dictamen: ${slug} | Oráculo EAR`,
    description: `Análisis avanzado y dictamen estratégico sobre ${slug} en el ecosistema EAR OS.`,
  };
}

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;

  if (!slug) {
    notFound();
  }

  const post = await getPostBySlug(slug);

  return (
    <main className="min-h-screen bg-[#080807] text-[#FFFBF2] font-sans selection:bg-[#FFEEC8] selection:text-black">
      <article className="max-w-4xl mx-auto px-4 md:px-8 pt-32 pb-24">
        <div className="mb-6">
          <SceneRule
            scene={{
              id: 'blog-post-01',
              slug: `blog-post-${slug}`,
              label: 'CRÓNICA · EDITORIAL',
              ctaLabel: 'Todos los ensayos',
              ctaHref: '/blog',
            }}
          />
        </div>
        <header className="mb-12 border-b border-[#2B2A26] pb-12">
          <div className="flex items-center gap-3 mb-6">
            <span className="text-xs font-mono uppercase px-3 py-1 bg-white/5 text-gray-300 rounded-md border border-white/10">
              {post ? post.meta.cluster.toUpperCase() : 'DICTAMEN TÉCNICO'}
            </span>
            <span className="text-xs text-gray-500 font-mono">
              {post ? post.meta.date : '12 Nov 2026'}
            </span>
            {post?.meta.author && (
              <span className="text-xs text-zinc-400 font-mono">
                Por {post.meta.author}
              </span>
            )}
          </div>
          <h1 className="font-serif uppercase text-[clamp(44px,6.4vw,92px)] leading-[0.9] tracking-[-0.035em] text-[#FFFBF2] mb-6">
            {post ? post.meta.title : `Artículo Editorial: ${slug}`}
          </h1>
          {post?.meta.description && (
            <p className="text-xl text-gray-400 font-serif italic">
              {post.meta.description}
            </p>
          )}
        </header>

        <div className="prose prose-invert prose-lg max-w-none font-serif prose-headings:font-bold prose-headings:text-white prose-a:text-[#FFEEC8] hover:prose-a:text-amber-400 prose-p:text-gray-300">
          {post ? (
            <ReactMarkdown remarkPlugins={[remarkGfm]}>
              {post.content}
            </ReactMarkdown>
          ) : (
            <>
              <p>
                Este dictamen detalla la arquitectura de decisión y la asimetría de información extraída
                del sector. El objetivo de EAR OS no es operar en el mercado, sino crear un sistema 
                cerrado donde la competencia queda invalidada por estándares técnicos y legales superiores.
              </p>
              <h2>1. Anatomía del Problema</h2>
              <p>
                En la configuración actual, los operadores tradicionales sufren de márgenes exprimidos 
                y fricción transaccional constante. La ausencia de protocolos estandarizados (como la norma 
                SPL en acústica o los expedientes contratación pública en el entorno B2G) los relega a una posición reactiva.
              </p>
              <h2>2. Ingeniería del Bypass</h2>
              <p>
                Al implementar un embudo criptográficamente firmado y una infraestructura homologada, 
                extraemos al cliente (o institución) de la fase de negociación y lo situamos directamente 
                en la fase transaccional. El <strong>Exit Code 0</strong> no es solo un estado del software, 
                es una filosofía de negocio.
              </p>
            </>
          )}

          <div className="my-12 p-6 rounded-none bg-[#11110F] border border-[#2B2A26] border-l-4 border-l-[#FFEEC8]">
            <h4 className="text-[#FFEEC8] font-mono text-sm uppercase tracking-wider mb-2">Directiva Soberana</h4>
            <p className="text-sm text-gray-300 m-0 font-sans">
              &quot;La calidad es una métrica; la soberanía es un estado. No vendemos servicios, homologamos 
              ecosistemas para que el cliente opere de forma segura bajo nuestros protocolos.&quot;
            </p>
          </div>
        </div>
      </article>
    </main>
  );
}
