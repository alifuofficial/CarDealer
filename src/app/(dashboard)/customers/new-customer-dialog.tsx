"use client";

import React, { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { CustomerForm } from "@/components/customer-form";

interface NewCustomerDialogProps {
  showTrigger?: boolean;
  trigger?: React.ReactElement;
}

export function NewCustomerDialog({
  showTrigger = true,
  trigger,
}: NewCustomerDialogProps) {
  const [open, setOpen] = useState(false);
  const [sessionCount, setSessionCount] = useState(0);
  const router = useRouter();

  if (!showTrigger) return null;

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);
    if (!nextOpen) {
      setSessionCount(0);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger
        render={
          trigger ?? (
            <Button className="h-9 bg-blue-600 px-4 text-xs font-bold text-white hover:bg-blue-700 shadow-sm transition-all hover:shadow-md">
              <UserPlus className="mr-2 h-4 w-4" /> New Customer
            </Button>
          )
        }
      />
      <DialogContent className="sm:max-w-[460px]">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <DialogTitle className="text-xl font-bold text-slate-900">
              Quick Add Customer
            </DialogTitle>
            {sessionCount > 0 && (
              <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px] font-bold">
                {sessionCount} added
              </Badge>
            )}
          </div>
          <DialogDescription className="text-sm font-medium text-slate-500">
            Enter name and Ethiopian mobile number. Use Save &amp; Add Another for rapid entry.
          </DialogDescription>
        </DialogHeader>
        <div className="pt-3">
          <CustomerForm
            showSaveAndAnother={true}
            onSuccess={(_, mode) => {
              setSessionCount((c) => c + 1);
              router.refresh();
              if (mode === "done") {
                setOpen(false);
                setSessionCount(0);
              }
            }}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
