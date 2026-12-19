import React from 'react';
import { MoreVertical, BookOpen, Edit, Trash2, Folder } from 'lucide-react';
import type { BookMeta, Collection } from '../../../shared/types';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu';
import { Button } from '../ui/button';

interface BookActionsMenuProps {
  book: BookMeta;
  collections: Collection[];
  onOpen: (book: BookMeta) => void;
  onEdit: (book: BookMeta) => void;
  onDelete: (id: string) => void;
  onToggleCollection: (bookId: string, collectionId: string) => void;
  variant?: 'card' | 'row';
}

/**
 * Shared context dropdown menu for BookCard and BookRow with quick shelf assignment.
 */
export const BookActionsMenu: React.FC<BookActionsMenuProps> = ({
  book,
  collections,
  onOpen,
  onEdit,
  onDelete,
  onToggleCollection,
  variant = 'card',
}) => {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {variant === 'card' ? (
          <Button
            variant="secondary"
            size="icon"
            className="h-7 w-7 rounded-full bg-background/85 backdrop-blur-md shadow hover:bg-background"
          >
            <MoreVertical className="h-3.5 w-3.5" />
          </Button>
        ) : (
          <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg hover:bg-muted">
            <MoreVertical className="h-4 w-4" />
          </Button>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => onOpen(book)}>
          <BookOpen className="mr-2 h-4 w-4" /> Open Reader
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => onEdit(book)}>
          <Edit className="mr-2 h-4 w-4" /> Edit Details
        </DropdownMenuItem>
        {collections.length > 0 && (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <Folder className="mr-2 h-4 w-4" /> Collections
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="max-h-56 overflow-y-auto">
              {collections.map((col) => (
                <DropdownMenuCheckboxItem
                  key={col.id}
                  checked={book.collectionIds?.includes(col.id) ?? false}
                  onCheckedChange={() => onToggleCollection(book.id, col.id)}
                >
                  <span className="truncate">{col.name}</span>
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="text-destructive focus:text-destructive"
          onClick={() => onDelete(book.id)}
        >
          <Trash2 className="mr-2 h-4 w-4" /> Remove Book
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
