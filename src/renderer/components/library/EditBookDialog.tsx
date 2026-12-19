import React, { useState, useEffect } from 'react';
import { Folder } from 'lucide-react';
import type { BookMeta } from '../../../shared/types';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '../ui/dialog';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { useLibraryStore } from '../../stores/library-store';

interface EditBookDialogProps {
  book: BookMeta | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const EditBookDialog: React.FC<EditBookDialogProps> = ({
  book,
  open,
  onOpenChange,
}) => {
  const { updateBook, collections } = useLibraryStore();
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [publisher, setPublisher] = useState('');
  const [tags, setTags] = useState('');
  const [description, setDescription] = useState('');
  const [selectedCollections, setSelectedCollections] = useState<string[]>([]);

  useEffect(() => {
    if (book) {
      setTitle(book.title || '');
      setAuthor(book.author || '');
      setPublisher(book.publisher || '');
      setTags((book.tags || []).join(', '));
      setDescription(book.description || '');
      setSelectedCollections(book.collectionIds || []);
    }
  }, [book]);

  const toggleCollection = (collectionId: string) => {
    setSelectedCollections((prev) =>
      prev.includes(collectionId)
        ? prev.filter((id) => id !== collectionId)
        : [...prev, collectionId]
    );
  };

  const handleSave = async () => {
    if (!book) return;
    const tagList = tags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    await updateBook(book.id, {
      title: title.trim() || book.title,
      author: author.trim() || 'Unknown',
      publisher: publisher.trim() || undefined,
      tags: tagList,
      description: description.trim() || undefined,
      collectionIds: selectedCollections,
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit Book Details</DialogTitle>
        </DialogHeader>

        <div className="grid gap-3 py-3 text-sm">
          <div>
            <label className="text-xs font-semibold text-muted-foreground mb-1 block">
              Title
            </label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Book Title"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground mb-1 block">
              Author
            </label>
            <Input
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              placeholder="Author Name"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground mb-1 block">
              Publisher
            </label>
            <Input
              value={publisher}
              onChange={(e) => setPublisher(e.target.value)}
              placeholder="Publisher"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground mb-1 block">
              Tags (comma separated)
            </label>
            <Input
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="Fiction, Sci-Fi, Favorites"
            />
          </div>

          {collections.length > 0 && (
            <div>
              <label className="text-xs font-semibold text-muted-foreground mb-1.5 block">
                Collections / Shelves
              </label>
              <div className="flex flex-wrap gap-1.5">
                {collections.map((col) => {
                  const active = selectedCollections.includes(col.id);
                  return (
                    <button
                      key={col.id}
                      type="button"
                      onClick={() => toggleCollection(col.id)}
                      className={`inline-flex items-center space-x-1.5 rounded-lg px-2.5 py-1 text-xs border transition-colors ${
                        active
                          ? 'bg-primary text-primary-foreground border-primary font-medium'
                          : 'bg-muted/40 text-muted-foreground border-border hover:text-foreground'
                      }`}
                    >
                      <Folder className="h-3 w-3" />
                      <span>{col.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <label className="text-xs font-semibold text-muted-foreground mb-1 block">
              Description
            </label>
            <textarea
              className="flex min-h-[80px] w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Book description or synopsis"
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleSave}>Save Changes</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
